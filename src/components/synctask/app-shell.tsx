"use client";

import { useSyncTask } from "@/lib/store";
import type { SectionKey } from "@/types";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  CheckSquare,
  CalendarDays,
  HeartPulse,
  Timer,
  Users,
  Shield,
  User as UserIcon,
  Bell,
  Moon,
  Sun,
} from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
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
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

interface NavItem {
  key: SectionKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { key: "dashboard", label: "Home", icon: LayoutDashboard },
  { key: "tasks",     label: "Tasks", icon: CheckSquare },
  { key: "calendar",  label: "Calendar", icon: CalendarDays },
  { key: "wellbeing", label: "Wellbeing", icon: HeartPulse },
  { key: "focus",     label: "Focus", icon: Timer },
  { key: "team",      label: "Team", icon: Users },
  { key: "admin",     label: "Admin", icon: Shield },
  { key: "profile",   label: "Profile", icon: UserIcon },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const section = useSyncTask((s) => s.section);
  const setSection = useSyncTask((s) => s.setSection);
  const currentUser = useSyncTask((s) => s.currentUser);
  const notifications = useSyncTask((s) => s.notifications);
  const markAllRead = useSyncTask((s) => s.markAllNotificationsRead);
  const mode = useSyncTask((s) => s.mode);
  const unread = notifications.filter((n) => !n.read_at).length;
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const initials = currentUser.display_name
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("");

  const modeLabel = mode === "team" ? "Team Mode" : mode === "duo" ? "Duo Mode" : "Solo Mode";

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Top bar */}
      <header className="sticky top-0 z-30 bg-background/80 backdrop-blur border-b border-border pt-safe">
        <div className="max-w-2xl mx-auto flex items-center justify-between px-3 sm:px-4 h-14">
          <div className="flex items-center gap-2 min-w-0">
            <div className="size-8 rounded-lg bg-primary text-primary-foreground grid place-items-center font-bold shrink-0">
              S
            </div>
            <div className="font-semibold tracking-tight truncate">SyncTask</div>
            <Badge variant="secondary" className="ml-1 hidden xs:inline-flex shrink-0">
              {modeLabel}
            </Badge>
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Toggle theme"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            >
              {mounted && theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </Button>

            <Sheet>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Notifications" className="relative">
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
                              {formatTimeAgo(n.created_at)}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </ScrollArea>
              </SheetContent>
            </Sheet>

            <Avatar className="size-8 ml-1">
              <AvatarFallback className="text-xs bg-primary/15 text-primary">
                {initials}
              </AvatarFallback>
            </Avatar>
          </div>
        </div>
      </header>

      {/* Main scrollable content */}
      <main className="flex-1 max-w-2xl w-full mx-auto px-3 sm:px-4 pb-32 pt-4">
        {children}
      </main>

      {/* Bottom navigation — persistent, mobile-first.
          8 items is too many for grid-cols-8 on a 360px screen;
          we use a horizontal scroll-snap container so all items
          remain reachable without shrinking labels to illegibility. */}
      <nav className="sticky bottom-0 z-30 bg-background/95 backdrop-blur border-t border-border pb-safe">
        <div className="max-w-2xl mx-auto flex items-stretch gap-0.5 px-1 overflow-x-auto no-scrollbar scroll-snap-x">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.key;
            return (
              <button
                key={item.key}
                onClick={() => setSection(item.key)}
                className={cn(
                  "flex flex-col items-center justify-center gap-0.5 py-2 px-2.5 rounded-md transition-colors min-h-[52px] min-w-[56px] shrink-0 scroll-snap-start",
                  active ? "text-primary" : "text-muted-foreground hover:text-foreground"
                )}
                aria-current={active ? "page" : undefined}
                aria-label={item.label}
              >
                <Icon className="size-[20px] shrink-0" />
                <span className="text-[10px] font-medium leading-none whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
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
