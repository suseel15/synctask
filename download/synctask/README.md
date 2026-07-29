# SyncTask — Real-Time Collaborative Task Management & Team Productivity Platform

> Mobile-first task management with consent-gated Android usage insights and AI-powered productivity analysis.

**Two modes on one shared architecture:**
- **Duo Mode** — two paired users collaborating as equals on shared/personal tasks
- **Team Mode** — one Admin manages multiple Members with assigned + open-pool tasks, and (with explicit per-member consent) can view real device usage data to understand productivity and task delays

---

## Tech stack

| Layer | Tech |
|-------|------|
| Frontend | Next.js 16 (App Router), React 19, TypeScript 5, Tailwind CSS 4, shadcn/ui |
| State | Zustand (client), TanStack Query (server) |
| Charts | Recharts |
| Mobile packaging | Capacitor (wraps the PWA in a native Android shell) |
| Backend | Supabase — Postgres, Auth, Realtime, Storage, RLS |
| AI | Google Gemini (or `z-ai-web-dev-sdk` for sandbox/preview) |
| Native usage data | Android `UsageStatsManager` via custom Capacitor plugin (Kotlin) |
| Notifications | Supabase Realtime (in-app), Web Push (PWA), SMTP HTML email |
| Deployment | Vercel (web) + Google Play (Android) |

iOS is **not supported** for usage monitoring — Apple does not expose per-app usage history to third-party apps outside parental-control/MDM contexts. The build targets Android as the primary and only platform for usage monitoring.

---

## What's in this repo

### Web app (runnable preview)

The root Next.js app is a fully interactive demo of the entire SyncTask platform. Open the preview and use the bottom navigation to switch between:

| Section | Features |
|---------|----------|
| **Dashboard** | Today's tasks, completed count, screen time, focus time, productivity score, open task pool, team status, AI assistant, recent activity |
| **Tasks** | Today / Pending / Open Pool / Overdue / Completed / All tabs. Create task in under 10s with Smart Due Date. Mark complete, "I'm Working On It" toggle, "Need Help" flag |
| **Calendar** | Interactive month calendar with task dots (has-task vs all-completed), tap a date to see its tasks |
| **Wellbeing** | Today's screen time / unlocks / screen-on duration, most-used apps with progress bars, app-split pie chart, weekly bar graph. All driven by (simulated) `UsageStatsManager` data |
| **Focus** | 25/45/60/custom-minute sessions with live countdown, task counter, session log |
| **Team** | Workload board (Free / Working / Busy columns), open task pool with "Take This Task" claim flow, team activity feed |
| **Admin** | Team summary stats, member selector with consent badges, individual consent-gated wellbeing detail view, missed-task app attribution with AI insight, full task completion history |
| **Profile** | Mode switcher (Duo/Team/Solo), privacy & consent toggles, push + email notification preferences, theme switch |

### Deliverables for production deployment

| File | Purpose |
|------|---------|
| `supabase/migrations/0001_initial.sql` | Full schema + RLS policies (including consent-gated admin exception) + `claim_open_task()` race-safe function + activity trigger + Realtime publication |
| `capacitor.config.ts` | Capacitor config (appId `app.synctask`, webDir `out`, plugin registration) |
| `android/app/src/main/AndroidManifest.xml` | Permissions incl. `PACKAGE_USAGE_STATS` (special app-op) |
| `android/app/src/main/java/com/synctask/MainActivity.kt` | BridgeActivity that registers `UsageStatsPlugin` |
| `android/app/src/main/java/com/synctask/usage/UsageStatsPlugin.kt` | Kotlin plugin bridging `UsageStatsManager` to JS |
| `android/app/src/main/java/com/synctask/usage/UsageStatsPlugin.java` | Java alternative (pick one) |
| `src/lib/supabase.ts` | Production Supabase client (drop-in) |
| `src/lib/sync-pipeline.ts` | Foreground / hourly / midnight archive pipeline |
| `src/lib/usage-stats-bridge.ts` | Typed JS interface to the native plugin |
| `src/lib/ai.ts` | AI client wrapper + `GROUNDING_SYSTEM_PROMPT` |
| `src/app/api/ai/route.ts` | POST endpoint for the AI assistant chat |
| `src/app/api/ai/missed-task/route.ts` | POST endpoint for missed-task app attribution |
| `download/synctask/Android-Setup-Guide.md` | Step-by-step Android build & deployment guide |

---

## Architecture at a glance

```
┌─────────────────────────────────────────────────────────────┐
│                  Capacitor Android shell                     │
│  ┌─────────────────────────────────────────────────────┐    │
│  │   Next.js PWA (web view)                            │    │
│  │   • React 19 + Tailwind 4 + shadcn/ui               │    │
│  │   • Zustand store (state + actions)                 │    │
│  │   • Recharts (wellbeing dashboard)                  │    │
│  └─────────────┬───────────────────────┬───────────────┘    │
│                │                       │                    │
│                │ fetch (HTTPS)         │ Capacitor bridge   │
│                ▼                       ▼                    │
│  ┌──────────────────────┐  ┌──────────────────────────┐    │
│  │  Supabase            │  │  UsageStatsPlugin (Kt)   │    │
│  │  • Postgres + RLS    │  │  • checkPermission       │    │
│  │  • Auth (Email/Google│  │  • requestPermission     │    │
│  │  • Realtime channels │  │  • getDailyUsage         │    │
│  │  • Storage           │  │  • getWeeklyUsage        │    │
│  └──────────┬───────────┘  └──────────────────────────┘    │
│             │                                              │
└─────────────┼──────────────────────────────────────────────┘
              │
              ▼
   ┌────────────────────┐         ┌─────────────────────┐
   │  Gemini / z-ai LLM │         │  SMTP (Resend)      │
   │  (Next.js API)     │         │  Daily + weekly     │
   │  Grounded in user  │         │  email reports      │
   │  data only         │         └─────────────────────┘
   └────────────────────┘
```

---

## Smart Due Date (Part A §5)

| Picked date | Display |
|-------------|---------|
| Today | `Today` |
| Tomorrow | `Tomorrow` |
| Day after tomorrow | `Day After Tomorrow` |
| Any other date | `15 Aug 2026` |

Applies even if the user manually picks today's date from a calendar. Implemented in `src/lib/due-date.ts`.

---

## Consent enforcement — the four layers (Part C §32)

SyncTask **never** accesses usage data without explicit, separate, revocable opt-in. Enforcement happens at four layers — UI alone is never sufficient:

1. **UI**: persistent "Monitoring: ON — visible to admin" badge on Wellbeing tab
2. **Sync pipeline**: skips `getDailyUsage()` unless `user_settings.usage_tracking_enabled = true` AND OS permission granted
3. **Native plugin**: `getDailyUsage()` rejects if `AppOpsManager.checkOpNoThrow(OPSTR_GET_USAGE_STATS) != MODE_ALLOWED`
4. **Database RLS**: admin SELECT on `usage_snapshots`/`app_usage`/`daily_usage_archive` is gated by a **live** check on `team_members.monitoring_consent` — revoking consent instantly hides historical rows

---

## Open-pool claim — race-condition safe (Part A §8)

```sql
create or replace function claim_open_task(p_task_id uuid)
returns boolean language plpgsql security definer as $$
declare v_team_member tasks%rowtype;
begin
  -- Lock the row to prevent concurrent claim races
  select * from tasks where id = p_task_id and assigned_to is null
    and assignment_mode = 'open' and status <> 'completed'
    for update into v_team_member;
  if not found then return false; end if;
  update tasks set assigned_to = auth.uid(), claimed_at = now(), status = 'pending'
    where id = p_task_id and assigned_to is null;
  return found;
end; $$;
```

Two members tapping "Take this task" at the same millisecond — only one succeeds.

---

## AI grounding (Part B §21, §23)

Every AI response is grounded in real numbers from the user's accessible scope. The system prompt enforces:

- Use **only** the numbers in the prompt — never invent
- Strictly separate **MEASURED FACTS** from **SUGGESTIONS** (hedged language: "may have contributed", "it appears", "you might consider")
- Never claim causal relationship between app usage and task non-completion

The frontend builds a context payload from the authenticated user's tasks/usage (plus — for admins — team task data) and posts it to `/api/ai` or `/api/ai/missed-task`.

---

## Quick start

```bash
# 1. Install deps
bun install

# 2. Add Supabase env vars (optional — falls back to mock data)
cp .env.example .env.local
#   NEXT_PUBLIC_SUPABASE_URL=...
#   NEXT_PUBLIC_SUPABASE_ANON_KEY=...

# 3. Dev server
bun run dev

# 4. Lint
bun run lint

# 5. Build
bun run build

# 6. Capacitor Android
bunx cap sync android
cd android && ./gradlew assembleDebug
```

For the full Android build & deployment flow, see `download/synctask/Android-Setup-Guide.md`.

---

## License

Proprietary. © SyncTask.
