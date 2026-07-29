"use client";

import { useSyncTask } from "@/lib/store";
import { SectionHeader } from "@/components/synctask/section-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { TaskCard } from "@/components/synctask/task-card";
import { ActivityTimeline } from "@/components/synctask/activity-timeline";
import { CreateTaskSheet } from "@/components/synctask/create-task-sheet";
import { AIAssistantPanel } from "@/components/synctask/ai-assistant-panel";
import { formatMinutes } from "@/lib/due-date";
import {
  CheckCircle2,
  Clock,
  ListTodo,
  Loader2,
  Smartphone,
  Timer,
  TrendingUp,
} from "lucide-react";
import { isToday, parseISO } from "date-fns";
import { useHydrated } from "@/lib/use-hydrated";

function StatCard({
  icon: Icon,
  label,
  value,
  hint,
  tone = "default",
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  hint?: string;
  tone?: "default" | "primary" | "warning";
}) {
  return (
    <Card className="p-3">
      <div className="flex items-center gap-2 text-muted-foreground">
        <Icon className="size-3.5" />
        <span className="text-xs">{label}</span>
      </div>
      <div className="text-2xl font-semibold mt-1 tracking-tight">{value}</div>
      {hint && <div className="text-xs text-muted-foreground mt-0.5">{hint}</div>}
    </Card>
  );
}

export function DashboardSection() {
  const tasks = useSyncTask((s) => s.tasks);
  const currentUser = useSyncTask((s) => s.currentUser);
  const usage = useSyncTask((s) => s.usageSnapshot);
  const score = useSyncTask((s) => s.productivityScore);
  const focusSessions = useSyncTask((s) => s.focusSessions);
  const teamMembers = useSyncTask((s) => s.teamMembers);
  const presence = useSyncTask((s) => s.presence);
  const setSection = useSyncTask((s) => s.setSection);

  // ── Hydration gate ──
  // `isToday()` interprets timestamps in the local timezone, and the mock
  // data's `created_at`/`completed_at`/`started_at` values are computed via
  // `new Date(Date.now() - X)` at module-init time — which fires separately
  // on the server (SSR) and on the client (hydration). If those two
  // evaluations cross a date boundary (or sit in different TZs), the
  // "is this today?" check returns different answers and React throws a
  // hydration error. Defer all time-sensitive filtering to post-hydrate.
  const hydrated = useHydrated();

  const myTasks = tasks.filter((t) => t.assigned_to === currentUser.id || t.created_by === currentUser.id);
  const todayTasks = hydrated
    ? myTasks.filter((t) => t.due_date && isToday(parseISO(t.due_date)))
    : [];
  const pending = myTasks.filter((t) => t.status !== "completed");
  const completedToday = hydrated
    ? myTasks.filter((t) => t.status === "completed" && t.completed_at && isToday(new Date(t.completed_at)))
    : [];
  const openPool = tasks.filter((t) => t.assignment_mode === "open" && !t.assigned_to);

  const focusToday = hydrated
    ? focusSessions
        .filter((s) => s.started_at && isToday(new Date(s.started_at)))
        .reduce((sum, s) => sum + s.duration_minutes, 0)
    : 0;

  const onlineMembers = teamMembers.filter((m) => presence[m.user_id]?.status === "online");

  return (
    <div className="space-y-5">
      <SectionHeader
        title={`Hi, ${currentUser.display_name.split(" ")[0]}`}
        subtitle="Here's your team at a glance."
        action={<CreateTaskSheet />}
      />

      {/* Top stat grid */}
      <div className="grid grid-cols-2 gap-2">
        <StatCard
          icon={ListTodo}
          label="Today's tasks"
          value={String(todayTasks.length)}
          hint={`${pending.length} pending total`}
          tone="primary"
        />
        <StatCard
          icon={CheckCircle2}
          label="Completed today"
          value={String(completedToday.length)}
          hint={`${Math.round((completedToday.length / Math.max(myTasks.length, 1)) * 100)}% of your tasks`}
        />
        <StatCard
          icon={Smartphone}
          label="Screen time today"
          value={usage ? formatMinutes(usage.screen_time_minutes) : "—"}
          hint={`${usage?.unlock_count ?? 0} unlocks`}
          tone="warning"
        />
        <StatCard
          icon={Timer}
          label="Focus time today"
          value={formatMinutes(focusToday)}
          hint={`${focusSessions.length} sessions total`}
        />
      </div>

      {/* Productivity score + Open pool */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-muted-foreground">
              <TrendingUp className="size-4" />
              <span className="text-sm font-medium">Productivity score</span>
            </div>
            <Badge variant="secondary">Today</Badge>
          </div>
          <div className="flex items-end gap-2 mt-2">
            <div className="text-4xl font-bold tracking-tight">{score?.score ?? "—"}</div>
            <div className="text-sm text-muted-foreground pb-1">/ 100</div>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] sm:text-xs text-muted-foreground">
            <span className="truncate">Completion: {Math.round((score?.factors.completion_rate ?? 0) * 100)}%</span>
            <span className="truncate">On-time: {Math.round((score?.factors.on_time_rate ?? 0) * 100)}%</span>
            <span className="truncate">Focus: {score?.factors.focus_time_minutes ?? 0}m</span>
            <span className="truncate">Balance: {Math.round((score?.factors.screen_time_balance ?? 0) * 100)}%</span>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-muted-foreground">
              <Clock className="size-4" />
              <span className="text-sm font-medium">Open task pool</span>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setSection("team")}>
              View all
            </Button>
          </div>
          {openPool.length === 0 ? (
            <p className="text-sm text-muted-foreground mt-3">No tasks waiting to be claimed.</p>
          ) : (
            <div className="mt-2 space-y-2 max-h-32 overflow-y-auto">
              {openPool.slice(0, 3).map((t) => (
                <div key={t.id} className="text-sm">
                  <div className="font-medium truncate">{t.title}</div>
                  <div className="text-xs text-muted-foreground">Due {t.due_date}</div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Today's tasks */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
            Today&apos;s tasks
          </h2>
          <Button variant="link" size="sm" onClick={() => setSection("tasks")}>
            All tasks
          </Button>
        </div>
        <div className="space-y-2">
          {todayTasks.length === 0 && (
            <Card className="p-6 text-center text-sm text-muted-foreground">
              Nothing due today. Use Focus Mode to get ahead.
            </Card>
          )}
          {todayTasks.slice(0, 4).map((t) => (
            <TaskCard key={t.id} task={t} />
          ))}
        </div>
      </div>

      {/* Team status */}
      <Card className="p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
            Team status
          </div>
          <Button variant="ghost" size="sm" onClick={() => setSection("team")}>
            Open Team
          </Button>
        </div>
        <div className="flex items-center -space-x-2">
          {teamMembers.slice(0, 6).map((m) => {
            const p = presence[m.user_id];
            return (
              <div key={m.user_id} className="relative">
                <Avatar className="size-9 border-2 border-background">
                  <AvatarFallback className="text-xs bg-primary/15 text-primary">
                    {m.user?.display_name.split(" ").map((w) => w[0]).slice(0, 2).join("")}
                  </AvatarFallback>
                </Avatar>
                <span
                  className={`absolute bottom-0 right-0 size-3 rounded-full border-2 border-background ${
                    p?.status === "online" ? "bg-primary" :
                    p?.status === "away" ? "bg-yellow-500" : "bg-muted-foreground/40"
                  }`}
                />
              </div>
            );
          })}
          <div className="ml-3 self-center text-xs text-muted-foreground">
            {onlineMembers.length} online now
          </div>
        </div>
      </Card>

      {/* AI Assistant */}
      <AIAssistantPanel compact />

      {/* Recent activity */}
      <div>
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-2">
          Recent activity
        </h2>
        <ActivityTimeline limit={6} height="h-64" />
      </div>
    </div>
  );
}
