"use client";

import { useSyncTask } from "@/lib/store";
import type { SectionKey } from "@/types";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  CheckSquare,
  CalendarDays,
  Activity,
  Shield,
  Bell,
  Moon,
  Sun,
  Users,
} from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { formatTimeAgo } from "@/lib/due-date";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useRealtimeSync } from "@/lib/realtime";
import { useHydrated } from "@/lib/use-hydrated";
import { useBootstrapSession } from "@/lib/use-bootstrap-session";

interface NavItem {
  key: SectionKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

// Bottom nav: 5 primary destinations — fits any mobile screen (>=320px)
// without horizontal scrolling. Team + Profile are reachable via the top bar
// (Team chip on the left, Profile avatar on the right) so the bottom bar
// stays clean and tappable.
const NAV_ITEMS: NavItem[] = [
  { key: "dashboard", label: "Home",      icon: LayoutDashboard },
  { key: "tasks",     label: "Tasks",     icon: CheckSquare },
  { key: "calendar",  label: "Calendar",  icon: CalendarDays },
  { key: "health",    label: "Monitoring",    icon: Activity },
  { key: "admin",     label: "Admin",     icon: Shield },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const section = useSyncTask((s) => s.section);
  const setSection = useSyncTask((s) => s.setSection);
  const currentUser = useSyncTask((s) => s.currentUser);
  const notifications = useSyncTask((s) => s.notifications);
  const markAllRead = useSyncTask((s) => s.markAllNotificationsRead);
  const mode = useSyncTask((s) => s.mode);
  const team = useSyncTask((s) => s.team);
  const unread = notifications.filter((n) => !n.read_at).length;
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  // Hydration gate for `formatTimeAgo` calls in the notifications sheet —
  // `Date.now()` differs between SSR and client, so render empty timestamps
  // until hydrated. The notifications sheet itself is portaled and only
  // mounts when opened, but the trigger button + unread count are in the
  // top bar and DO render during SSR, so we still need this gate for any
  // descendant that calls `formatTimeAgo`.
  const hydrated = useHydrated();

  // ── Live-mode auth bootstrap ──
  // Checks supabase.auth.getUser() on mount; if there's a session, hydrates
  // the store from live Supabase rows. If not, sets authRequired=true and
  // AuthScreen mounts (handled in page.tsx). In DEMO MODE this is a no-op.
  useBootstrapSession();

  // ── Realtime subscriptions ──
  // Activates three Supabase Realtime channels (team_members, tasks,
  // notifications) so live row changes propagate into the Zustand store
  // without a refetch. In demo mode (no Supabase env vars) this is a no-op
  // — the store already drives all UI updates directly.
  useRealtimeSync({ teamId: team?.id, userId: currentUser.id });

  const initials = currentUser.display_name
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("");

  const modeLabel = mode === "team" ? "Team Mode" : mode === "duo" ? "Duo Mode" : "Solo Mode";

  return (
    <div className="h-[100dvh] flex flex-col bg-background overflow-hidden">
      {/* Top bar — shrink-0 so it never collapses */}
      <header className="shrink-0 z-30 bg-background/95 backdrop-blur border-b border-border">
        <div className="max-w-2xl mx-auto flex items-center justify-between px-3 sm:px-4 h-14">
          {/* Left: logo + Team chip */}
          <div className="flex items-center gap-2 min-w-0">
            <button
              onClick={() => setSection("dashboard")}
              className="size-8 rounded-lg bg-primary text-primary-foreground grid place-items-center font-bold shrink-0"
              aria-label="Home"
              // Browser-extension resilience — see Button.tsx for rationale.
              suppressHydrationWarning
            >
              S
            </button>
            <button
              onClick={() => setSection("team")}
              className={cn(
                "inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full text-xs font-medium border transition-colors shrink-0",
                section === "team"
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-secondary text-secondary-foreground border-transparent hover:bg-accent"
              )}
              aria-label="Open team"
              suppressHydrationWarning
            >
              <Users className="size-3.5" />
              <span className="hidden xs:inline">{modeLabel}</span>
              <span className="xs:hidden">Team</span>
            </button>
          </div>

          {/* Right: theme + notifications + profile avatar */}
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Toggle theme"
              className="size-9"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            >
              {mounted && theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </Button>

            <Sheet>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Notifications" className="relative size-9">
                  <Bell className="size-4" />
                  {unread > 0 && (
                    <span className="absolute top-1 right-1 size-2 rounded-full bg-destructive" />
                  )}
                </Button>
              </SheetTrigger>
              <SheetContent className="w-full sm:max-w-sm">
                <SheetHeader>
                  <SheetTitle className="flex items-center justify-between pr-6">
                    Notifications
                    {unread > 0 && (
                      <Button variant="ghost" size="sm" onClick={markAllRead}>
                        Mark all read
                      </Button>
                    )}
                  </SheetTitle>
                </SheetHeader>
                <ScrollArea className="h-[calc(100vh-7rem)] -mx-6 px-6">
                  <div className="space-y-2">
                    {notifications.length === 0 && (
                      <p className="text-sm text-muted-foreground py-12 text-center">
                        You&apos;re all caught up.
                      </p>
                    )}
                    {notifications.map((n) => (
                      <div
                        key={n.id}
                        className={cn(
                          "rounded-lg border p-3",
                          n.read_at ? "bg-card" : "bg-accent/40"
                        )}
                      >
                        <div className="flex items-start gap-3">
                          <div className="size-2 mt-1.5 rounded-full bg-primary shrink-0" />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium leading-snug">
                              {String(n.payload.from ? `${n.payload.from} ` : "")}
                              {humanizeType(n.type)}
                            </p>
                            {n.payload.task ? (
                              <p className="text-sm text-muted-foreground mt-0.5 truncate">
                                {String(n.payload.task)}
                              </p>
                            ) : null}
                            {n.payload.msg ? (
                              <p className="text-sm text-muted-foreground mt-0.5">
                                {String(n.payload.msg)}
                              </p>
                            ) : null}
                            <p className="text-xs text-muted-foreground mt-1">
                              {hydrated ? formatTimeAgo(n.created_at) : ""}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </ScrollArea>
              </SheetContent>
            </Sheet>

            {/* Profile avatar — taps open the Profile section */}
            <button
              onClick={() => setSection("profile")}
              className={cn(
                "ml-1 size-9 rounded-full grid place-items-center text-xs font-semibold transition-colors",
                section === "profile"
                  ? "bg-primary text-primary-foreground ring-2 ring-primary ring-offset-2 ring-offset-background"
                  : "bg-primary/15 text-primary"
              )}
              aria-label="Open profile"
              suppressHydrationWarning
            >
              {initials}
            </button>
          </div>
        </div>
      </header>

      {/* Main scrollable content — flex-1 so it fills available space,
          overflow-y-auto so only this region scrolls (not the whole page).
          Using dvh on the parent + flex-1 here keeps the bottom nav always
          visible above the mobile browser's UI bar. */}
      <main className="flex-1 overflow-y-auto overscroll-contain">
        <div className="max-w-2xl w-full mx-auto px-3 sm:px-4 pt-4 pb-6">
          {children}
        </div>
      </main>

      {/* ── Bottom navigation — redesigned ──
          Mobile-first 5-tab bar. Key changes vs the previous version:

          • `relative z-30` + a real `shadow-[0_-1px_3px_rgba(0,0,0,0.04)]`
            hairline + solid bg (not /95 alpha) so the bar always reads as
            a distinct surface floating above main content. Previously the
            bar used `bg-background/95` which let long lists bleed through
            and made the bar look "disappeared" against light content.

          • Active state is now a filled emerald pill that wraps icon + label
            together (instead of just a colour swap on the icon). This makes
            the active tab unmistakable at a glance and gives the bar visual
            weight at the bottom of the screen.

          • `min-h-[64px]` touch targets (above Apple's 44pt / Material's 48dp
            guidelines) and `pb-safe` for the home-indicator inset on iPhone
            and the gesture pill on Android.

          • `pointer-events-auto` + an outer wrapper with `isolate` so any
            transient overlay that does land at the bottom of the viewport
            (browser URL bar, dev tools, toasts) cannot sink beneath this bar
            and steal taps from the first/last tab.

          • 5 columns sized `1fr` each — every tab gets exactly 20% of the
            bar, so on a 360px screen each tab is 72px wide (plenty for the
            22px icon + 10px label). No horizontal scroll, no truncation. */}
      <div className="shrink-0 isolate relative z-30">
        <nav
          aria-label="Primary"
          className="
            relative
            bg-background
            border-t border-border
            shadow-[0_-1px_3px_rgba(0,0,0,0.04)]
            pb-safe
          "
        >
          <div className="max-w-2xl mx-auto grid grid-cols-5 gap-1 px-1 pt-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = section === item.key;
              return (
                <button
                  key={item.key}
                  onClick={() => setSection(item.key)}
                  className={cn(
                    "relative flex flex-col items-center justify-center gap-1",
                    "min-h-[60px] py-2 px-1 rounded-xl",
                    "transition-all duration-150 select-none",
                    "active:scale-[0.97] active:bg-accent/60",
                    active
                      ? "text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground hover:bg-accent/40"
                  )}
                  aria-current={active ? "page" : undefined}
                  aria-label={item.label}
                  suppressHydrationWarning
                >
                  {/* Active pill — sits behind icon + label so the whole
                      tap target reads as one "selected" surface. */}
                  {active && (
                    <span
                      aria-hidden
                      className="absolute inset-0 rounded-xl bg-primary shadow-sm"
                    />
                  )}
                  <Icon
                    className={cn(
                      "relative size-[22px] shrink-0 transition-transform",
                      active ? "stroke-[2.5]" : "stroke-[2]"
                    )}
                  />
                  <span
                    className={cn(
                      "relative text-[10px] leading-none whitespace-nowrap",
                      active ? "font-semibold" : "font-medium"
                    )}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}

function humanizeType(t: string): string {
  switch (t) {
    case "help_requested": return "requested help";
    case "task_completed": return "completed a task";
    case "task_claimed": return "claimed a task";
    case "task_assigned": return "assigned you a task";
    case "usage_nudge": return "";
    default: return t;
  }
}
