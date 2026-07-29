---
Task ID: navbar-redesign-1
Agent: main
Task: User reported the bottom navbar had "disappeared". Diagnose root cause and redesign so it reliably shows.

Work Log:
- Inspected `src/components/synctask/app-shell.tsx` — DOM check confirmed all 5 nav buttons were technically rendering at correct positions (y=748–804 within 812 viewport).
- Took a viewport screenshot and ran VLM analysis on the bottom strip: discovered a red "1 Issue" pill (Next.js build-error overlay from stale `Module not found: '@/components/synctask/sections/health'` errors in `dev.log`) was overlapping the first two nav buttons (Home, Tasks), making them invisible to the user.
- After restarting the dev server the "1 Issue" pill cleared, but a circular Next.js DevTools "N" launcher at bottom-left still covered the Home tab icon.
- Root cause: Next.js dev-mode overlays (`devIndicators`) position themselves at the bottom-left of the viewport and visually replace the first nav item.

Stage Summary:
- Set `devIndicators: false` in `next.config.ts` to suppress both the build-error pill and the DevTools "N" launcher in dev mode (they never appear in production anyway).
- Redesigned the bottom nav in `app-shell.tsx`:
  • Solid `bg-background` (was `/95` alpha — content bled through on long lists).
  • Active state is now a filled emerald pill wrapping icon + label together (was just a colour swap on the icon).
  • Hairline top shadow `shadow-[0_-1px_3px_rgba(0,0,0,0.04)]` for elevation.
  • `min-h-[60px]` rounded-xl touch targets with `active:scale-[0.97]` press feedback.
  • Outer wrapper uses `isolate` + `relative z-30` so no overlay can sink beneath and steal taps.
  • `pb-safe` retained for iPhone home-indicator + Android gesture-pill insets.
- Verified all 5 sections (Home / Tasks / Calendar / Health / Admin) via screenshots + VLM — every tab shows the correct active pill, no overlays, all 5 items visible.
- Final screenshot: `/home/z/my-project/download/synctask-navbar-redesigned.png`

Files changed:
- `next.config.ts` — added `devIndicators: false`
- `src/components/synctask/app-shell.tsx` — redesigned `<nav>` block (~85 lines)

---
Task ID: admin-assign-tasks-1
Agent: main
Task: User asked "admin assign task for the team members" — surface a clear admin-driven task-assignment flow.

Work Log:
- Inspected existing `CreateTaskSheet.tsx` — it already supported assign-to-member (Team Mode → Assignment = Assigned → Select dropdown), but the trigger was only exposed in the Home / Tasks / Team sections, NOT in the Admin section.
- Inspected `AdminSection` (`sections/admin.tsx`) — Workload tab showed summary stats + open pool, but had no per-member assignment entry point.
- Refactored `CreateTaskSheet` to accept optional props:
  • `presetAssignedTo` — user_id to pre-select (forces Assigned mode + pre-fills the Select)
  • `triggerLabel`, `triggerVariant`, `triggerSize`, `triggerClassName` — let callers contextualise the trigger button
  • `handleOpenChange` — applies the preset when the sheet opens
  • Sheet title + description now contextualised ("Assign task to Priya Patel")
- Added `AdminAssignPanel` component to the Admin Workload tab:
  • Lists every active team member (excludes admin)
  • Each row shows: avatar with presence dot, name, workload summary (Free / Working · N open / Busy · N open), and an outline "Assign to [first name]" button
  • Tapping the row's avatar/name opens that member's Health detail (existing flow, unchanged)
  • Tapping the "Assign" button opens `CreateTaskSheet` pre-scoped to that member
- Added an `action={<CreateTaskSheet triggerLabel="Assign task" />}` to the Admin SectionHeader so there's also a generic "Assign task" CTA at the top (admin can pick the assignee inside the sheet).
- Verified end-to-end via headless browser:
  1. Admin taps bottom-nav Admin → Workload tab → sees "Assign tasks" section with 5 member rows
  2. Admin taps "Assign to Priya" → sheet opens pre-scoped (title: "Assign task to Priya Patel", mode = Assigned, assignee dropdown pre-filled)
  3. Admin types "Write Q3 launch announcement" → taps "Create task"
  4. Task appears in Admin Task History (Priya as assignee) and Tasks section
  5. Toast confirms creation

Stage Summary:
- Admin now has two assignment entry points:
  1. Header button "Assign task" (generic — pick assignee in sheet)
  2. Per-member "Assign to [name]" buttons in the Workload tab (one-tap scoped)
- Reused the existing `createTask` store action — no schema or RLS changes needed (admin's `created_by` is automatically set to the current user; `assigned_to` flows through unchanged).
- Per-member Assign button shows live workload context (Free/Working/Busy + open count) so admin can make informed decisions before assigning.
- Mobile-first: rows are 56px tall (thumb-reachable), Assign button is a 32px-tall outline button on the right edge (thumb zone).
- Final screenshots:
  • `/home/z/my-project/download/synctask-admin-assign-tasks.png` — Admin Workload tab with per-member Assign buttons
  • `/home/z/my-project/download/synctask-admin-assign-sheet.png` — Assign sheet pre-scoped to Priya

Files changed:
- `src/components/synctask/create-task-sheet.tsx` — added props (presetAssignedTo, triggerLabel/Variant/Size/ClassName), `handleOpenChange`, dynamic sheet title/description
- `src/components/synctask/sections/admin.tsx` — added `CreateTaskSheet` import, `ListChecks`/`UserPlus` icons, `AdminAssignPanel` component (~95 lines), wired into SectionHeader action + Workload tab
