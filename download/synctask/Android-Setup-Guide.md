# SyncTask — Android Setup & Production Deployment Guide

This guide walks you through taking the SyncTask Next.js web app and shipping it as a native Android app via Capacitor, with full `UsageStatsManager` integration and consent-gated admin monitoring.

---

## 1. Prerequisites

| Tool | Version |
|------|---------|
| Node.js | 18+ (Bun recommended) |
| Android Studio | Hedgehog (2023.1) or newer |
| Android SDK | API 34 (Android 14) |
| JDK | 17 |
| Supabase project | Any tier |
| Google Gemini API key | For AI features (or substitute `z-ai-web-dev-sdk`) |

---

## 2. Supabase setup

1. Create a new Supabase project at https://supabase.com.
2. Open the SQL editor and paste the contents of `supabase/migrations/0001_initial.sql`. Run it.
3. The migration creates every table, index, RLS policy, the `claim_open_task()` race-safe function, the activity-log trigger, and adds tables to the `supabase_realtime` publication.
4. In `Settings → API`, copy:
   - `Project URL` → `NEXT_PUBLIC_SUPABASE_URL`
   - `anon public` key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
5. In `Authentication → Providers`, enable **Email** and **Google**.
6. In `Authentication → URL Configuration`, add your redirect URLs:
   - `https://<your-vercel-domain>/auth/callback`
   - `app.synctask://auth/callback` (Capacitor deep link)

---

## 3. Environment variables

Create `.env.local` at the project root:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://<your-project>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-key>

# Production: Google Gemini
GEMINI_API_KEY=<your-key>

# OR: keep using the bundled z-ai-web-dev-sdk (default in this repo)
# — no key needed for sandbox/preview.

# Email (SMTP) — e.g. Resend
SMTP_HOST=smtp.resend.com
SMTP_PORT=465
SMTP_USER=resend
SMTP_PASSWORD=<key>
EMAIL_FROM="SyncTask <noreply@synctask.app>"
```

---

## 4. Web build (Vercel)

```bash
bun install
bun run build        # static export to ./out (configured in next.config.ts)
```

Deploy `./out` to Vercel (or any static host). SyncTask is a PWA — `next-pwa` or a service worker registered in `src/app/layout.tsx` handles offline caching.

---

## 5. Capacitor Android wrapper

### 5.1 Install Capacitor

```bash
bun add @capacitor/core @capacitor/cli @capacitor/android @capacitor/push-notifications @capacitor/local-notifications
bunx cap init SyncTask app.synctask --web-dir=out
```

This repository already ships `capacitor.config.ts` — review and adjust as needed.

### 5.2 Add the Android platform

```bash
bunx cap add android
bunx cap sync android
```

### 5.3 Copy the native plugin

The repository contains both a Kotlin and a Java implementation of `UsageStatsPlugin`. Pick **one** and delete the other:

- Kotlin: `android/app/src/main/java/com/synctask/usage/UsageStatsPlugin.kt` (preferred)
- Java:   `android/app/src/main/java/com/synctask/usage/UsageStatsPlugin.java`

`MainActivity.kt` already registers the Kotlin plugin in `onCreate`:

```kotlin
class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        registerPlugin(UsageStatsPlugin::class.java)
        super.onCreate(savedInstanceState)
    }
}
```

### 5.4 Manifest

`android/app/src/main/AndroidManifest.xml` is pre-configured with:

```xml
<uses-permission android:name="android.permission.PACKAGE_USAGE_STATS"
    tools:ignore="ProtectedPermissions" />
```

This is a **special app-op** permission — it cannot be granted via a runtime dialog. The user must toggle it manually in `Settings → Apps → Special app access → Usage access → SyncTask → Allow`. The app handles this via `UsageStats.requestPermission()`, which launches the system settings screen, and re-checks on resume.

### 5.5 Build the APK / AAB

```bash
cd android
./gradlew assembleDebug    # debug APK at android/app/build/outputs/apk/debug/app-debug.apk
./gradlew bundleRelease    # Play Store AAB at android/app/build/outputs/bundle/release/app-release.aab
```

Upload the AAB to the Google Play Console. iOS is **not supported** — Apple does not expose per-app usage history to third-party apps.

---

## 6. JS ↔ Native bridge

`src/lib/usage-stats-bridge.ts` exposes the typed Capacitor plugin interface. In the browser (no Capacitor), `getUsageStatsPlugin()` returns `null` and the app gracefully falls back to mock data so you can develop the UI without a device.

```ts
const plugin = getUsageStatsPlugin();
if (!plugin) return; // browser preview

const { granted } = await plugin.checkPermission();
if (!granted) {
  await plugin.requestPermission(); // launches system settings
  return;
}

const today = await plugin.getDailyUsage({ date: new Date().toISOString().slice(0, 10) });
// → { totalScreenTimeMinutes, unlockCount, screenOnMinutes, apps: [...] }
```

---

## 7. Sync pipeline

`src/lib/sync-pipeline.ts` implements three triggers:

| Trigger | Function | Action |
|---------|----------|--------|
| App foreground / resume | `syncTodayUsage()` | Upsert `usage_snapshots` + `app_usage` for today |
| Hourly while app is open | `syncTodayUsage()` | Same — Android restricts true background execution |
| Local midnight (or first open after) | `archiveYesterday()` | Write finalized row to `daily_usage_archive` (unique on `(user_id, date)`) |

All writes go through the authenticated Supabase client; RLS enforces own-row-only writes plus the consent-gated admin SELECT exception.

---

## 8. Consent enforcement (the four layers)

SyncTask never accesses usage data without explicit, separate, revocable opt-in. Enforcement happens at **four** layers — UI alone is never sufficient:

| Layer | Where | Rule |
|-------|-------|------|
| 1. UI | `WellbeingSection`, `ProfileSection` | Persistent badge "Monitoring: ON — visible to admin" |
| 2. Sync | `sync-pipeline.ts` | Skips `getDailyUsage()` unless `user_settings.usage_tracking_enabled = true` AND OS permission granted |
| 3. Native | `UsageStatsPlugin` | `getDailyUsage()` rejects if `AppOpsManager.checkOpNoThrow(OPSTR_GET_USAGE_STATS) != MODE_ALLOWED` |
| 4. Database | RLS policy `usage_snapshots admin consented select` | Admin SELECT is gated by a **live** check on `team_members.monitoring_consent` — revoking consent instantly hides historical rows |

If a member revokes the OS permission directly from phone settings, the next sync detects it, auto-flips `monitoring_consent` to `false`, and emits a `consent_revoked` activity event. The admin dashboard immediately sees "no longer sharing usage data".

---

## 9. AI grounding

`src/lib/ai.ts` injects the `GROUNDING_SYSTEM_PROMPT` into every AI call:

- Use **only** the numbers and facts in the prompt — never invent usage minutes or task counts.
- Strictly separate **MEASURED FACTS** (real numbers, stated plainly) from **SUGGESTIONS** (hedged language: "may have contributed", "it appears", "you might consider").
- Never claim causal relationship between app usage and task non-completion.

The frontend (`ai-assistant-panel.tsx` and `sections/admin.tsx` → `MissedTaskAttribution`) builds the context payload from the authenticated user's accessible scope and posts it to `/api/ai` or `/api/ai/missed-task`. To swap `z-ai-web-dev-sdk` for Google Gemini, edit `src/lib/ai.ts`:

```ts
import { GoogleGenerativeAI } from "@google/generative-ai";
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);
const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
const result = await model.generateContent(`${systemPrompt}\n\n${userPrompt}`);
return result.response.text();
```

---

## 10. Folder structure (production)

```
src/
├── app/
│   ├── page.tsx                  # main app shell (this preview)
│   ├── layout.tsx
│   ├── globals.css
│   └── api/
│       ├── ai/route.ts           # POST /api/ai — assistant chat
│       └── ai/missed-task/route.ts
├── components/
│   ├── ui/                       # shadcn/ui (existing)
│   └── synctask/
│       ├── app-shell.tsx
│       ├── sections/
│       │   ├── dashboard.tsx
│       │   ├── tasks.tsx
│       │   ├── calendar.tsx
│       │   ├── wellbeing.tsx
│       │   ├── focus.tsx
│       │   ├── team.tsx
│       │   ├── admin.tsx
│       │   └── profile.tsx
│       ├── task-card.tsx
│       ├── create-task-sheet.tsx
│       ├── activity-timeline.tsx
│       ├── ai-assistant-panel.tsx
│       ├── consent-badge.tsx
│       └── section-header.tsx
├── features/                     # feature-scoped modules
├── lib/
│   ├── store.ts                  # Zustand (state + actions)
│   ├── mock-data.ts              # demo data layer (swap for supabase)
│   ├── supabase.ts               # production client
│   ├── usage-stats-bridge.ts     # Capacitor plugin JS interface
│   ├── sync-pipeline.ts          # hourly/midnight sync
│   ├── ai.ts                     # Gemini/z-ai wrapper + grounding prompt
│   ├── due-date.ts               # Smart Due Date formatter
│   └── utils.ts
├── hooks/
├── types/index.ts                # 1:1 with Postgres schema
└── styles/

android/
└── app/src/main/
    ├── AndroidManifest.xml
    ├── java/com/synctask/
    │   ├── MainActivity.kt
    │   └── usage/UsageStatsPlugin.kt
    └── res/

supabase/migrations/0001_initial.sql
capacitor.config.ts
```

For real Next.js App Router routes (production), promote each section from `components/synctask/sections/*.tsx` to `app/(app)/dashboard/page.tsx`, `app/(app)/tasks/page.tsx`, etc. The components are already route-ready — they only need to be wrapped by `<AppShell>` in a shared layout.

---

## 11. CI/CD (Vercel + Google Play)

### Vercel (web)
- Connect the repo, set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in project env vars.
- Build command: `bun run build`
- Output: `.next/` (server) or `out/` (static export — recommended for Capacitor).

### Google Play (Android)
- GitHub Actions workflow:
  1. `bun install && bun run build` → produces `out/`.
  2. `bunx cap sync android`.
  3. `cd android && ./gradlew bundleRelease` (signs with `SIGNING_KEYSTORE` base64-encoded in secrets).
  4. Upload `app-release.aab` to Play Console via `r0adkll/upload-google-play@v1`.
- Internal testing track first, then promote to production.

---

## 12. Testing checklist

- [ ] Email + Google OAuth flows work on web
- [ ] Realtime task sync across two devices (open two browsers, create task in one, appears in the other within 1s)
- [ ] Open-pool claim is race-condition safe (two members tap "Take this task" simultaneously — only one succeeds, via the `claim_open_task()` SQL function)
- [ ] Smart Due Date display: pick today → "Today"; tomorrow → "Tomorrow"; +2 days → "Day After Tomorrow"; anything else → "15 Aug 2026"
- [ ] "I'm Working On It" toggle broadcasts in realtime, shows in Team Workload board under "Working" column
- [ ] Focus Mode countdown completes, session is logged, productivity score updates
- [ ] Wellbeing dashboard shows real Android UsageStatsManager data (not mock)
- [ ] Consent revocation test:
      1. Member grants consent
      2. Admin sees their data
      3. Member revokes in-app → admin's open detail view immediately shows "no longer sharing"
      4. Member revokes OS permission → `monitoring_consent` auto-flips to false on next sync
- [ ] AI assistant responses are grounded (no fabricated numbers)
- [ ] Missed-task attribution uses hedged language ("may have contributed", never "caused")
- [ ] Push notifications delivered (Web Push on PWA, FCM via Capacitor PushNotifications on Android)
- [ ] Email daily summary arrives branded, with unsubscribe link
