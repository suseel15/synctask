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
