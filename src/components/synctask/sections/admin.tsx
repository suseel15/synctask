"use client";

import { useState, useMemo } from "react";
import { useSyncTask } from "@/lib/store";
import { SectionHeader } from "@/components/synctask/section-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Progress } from "@/components/ui/progress";
import { ConsentBadge } from "@/components/synctask/consent-badge";
import { formatMinutes, formatSmartDueDate, formatTimeAgo } from "@/lib/due-date";
import {
  PieChart, Pie, Cell, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid,
} from "recharts";
import {
  ArrowLeft, CheckCircle2, Clock, Search, ShieldCheck, ShieldOff,
  Smartphone, Unlock, Timer, AlertTriangle, Loader2, Sparkles,
} from "lucide-react";
import { isPast, parseISO } from "date-fns";
import type { TeamMember } from "@/types";
import { toast } from "sonner";

const PIE_COLORS = ["#10B981", "#06B6D4", "#F59E0B", "#EF4444", "#8B5CF6", "#EC4899", "#14B8A6"];

function initials(name: string) {
  return name.split(" ").map((w) => w[0]).slice(0, 2).join("");
}

// ---------------------------------------------------------------------------
// Member Selector — list of all team members; non-consenting members are
// visible (so admin knows who is on the team) but NOT tappable into detail.
// ---------------------------------------------------------------------------
export function AdminSection() {
  const teamMembers = useSyncTask((s) => s.teamMembers);
  const tasks = useSyncTask((s) => s.tasks);
  const memberUsage = useSyncTask((s) => s.memberUsage);
  const setConsent = useSyncTask((s) => s.setMonitoringConsent);
  const watchlistApps = useSyncTask((s) => s.team?.watchlist_apps ?? ["WhatsApp", "Instagram", "YouTube"]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const selected = selectedId ? teamMembers.find((m) => m.user_id === selectedId) : null;
  // Re-verify consent live (Section 33 — "don't rely solely on list-level clickability")
  const selectedConsent = selected?.monitoring_consent ?? false;

  const filteredMembers = teamMembers.filter((m) =>
    m.role === "member" &&
    m.user?.display_name.toLowerCase().includes(query.toLowerCase())
  );

  if (selected && selectedConsent) {
    return (
      <MemberDetail
        member={selected}
        onBack={() => setSelectedId(null)}
        usage={memberUsage[selected.user_id]}
        tasks={tasks.filter((t) => t.assigned_to === selected.user_id)}
        watchlist={watchlistApps}
      />
    );
  }

  // If consent was revoked while detail was open → show the gate
  if (selected && !selectedConsent) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" onClick={() => setSelectedId(null)} className="gap-1">
          <ArrowLeft className="size-4" /> Back
        </Button>
        <Card className="p-8 text-center">
          <ShieldOff className="size-10 text-muted-foreground mx-auto mb-3" />
          <h2 className="text-lg font-semibold">This member is no longer sharing usage data</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Consent was revoked since you opened the list. You can still see {selected.user?.display_name}&apos;s task status on the workload board.
          </p>
          <Button className="mt-4" onClick={() => setSelectedId(null)}>Back to member list</Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Admin Dashboard"
        subtitle="Team oversight — usage views are consent-gated."
      />

      {/* Quick stats */}
      <AdminSummaryStats />

      {/* Member selector */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
            Member wellbeing
          </h2>
        </div>
        <div className="relative mb-3">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <Input
            placeholder="Search members…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-9"
          />
        </div>

        <div className="space-y-2">
          {filteredMembers.length === 0 && (
            <Card className="p-6 text-center text-sm text-muted-foreground">
              No members match your search.
            </Card>
          )}
          {filteredMembers.map((m) => (
            <MemberRow
              key={m.id}
              member={m}
              todayScreenTime={
                m.monitoring_consent ? memberUsage[m.user_id]?.snapshot.screen_time_minutes : null
              }
              onOpen={() => {
                if (!m.monitoring_consent) {
                  toast.info(`${m.user?.display_name} is not sharing usage data.`);
                  return;
                }
                setSelectedId(m.user_id);
              }}
              onToggleConsent={() => {
                setConsent(m.id, !m.monitoring_consent);
                toast.success(
                  !m.monitoring_consent
                    ? `${m.user?.display_name} is now sharing usage data with you`
                    : `Monitoring revoked for ${m.user?.display_name}`
                );
              }}
            />
          ))}
        </div>
      </div>

      <AdminTaskHistory />
    </div>
  );
}

function AdminSummaryStats() {
  const tasks = useSyncTask((s) => s.tasks);
  const teamMembers = useSyncTask((s) => s.teamMembers);
  const completed = tasks.filter((t) => t.status === "completed");
  const openPool = tasks.filter((t) => t.assignment_mode === "open" && !t.assigned_to);
  const sharing = teamMembers.filter((m) => m.role === "member" && m.monitoring_consent).length;
  const total = teamMembers.filter((m) => m.role === "member").length;

  return (
    <div className="grid grid-cols-3 gap-2">
      <Card className="p-2.5 sm:p-3">
        <div className="text-[11px] sm:text-xs text-muted-foreground truncate">Completed</div>
        <div className="text-xl sm:text-2xl font-semibold tabular-nums">{completed.length}</div>
        <div className="text-[11px] sm:text-xs text-muted-foreground">tasks</div>
      </Card>
      <Card className="p-2.5 sm:p-3">
        <div className="text-[11px] sm:text-xs text-muted-foreground truncate">Open pool</div>
        <div className="text-xl sm:text-2xl font-semibold tabular-nums">{openPool.length}</div>
        <div className="text-[11px] sm:text-xs text-muted-foreground">unclaimed</div>
      </Card>
      <Card className="p-2.5 sm:p-3">
        <div className="text-[11px] sm:text-xs text-muted-foreground truncate">Sharing</div>
        <div className="text-xl sm:text-2xl font-semibold tabular-nums">{sharing}/{total}</div>
        <div className="text-[11px] sm:text-xs text-muted-foreground">members</div>
      </Card>
    </div>
  );
}

function MemberRow({
  member,
  todayScreenTime,
  onOpen,
  onToggleConsent,
}: {
  member: TeamMember;
  todayScreenTime: number | null;
  onOpen: () => void;
  onToggleConsent: () => void;
}) {
  const presence = useSyncTask((s) => s.presence[member.user_id]);
  return (
    <Card className="p-3">
      <div className="flex items-center gap-3">
        <div className="relative shrink-0">
          <Avatar className="size-10">
            <AvatarFallback className="bg-primary/15 text-primary text-xs">
              {initials(member.user?.display_name ?? "?")}
            </AvatarFallback>
          </Avatar>
          <span
            className={`absolute -bottom-0.5 -right-0.5 size-3 rounded-full border-2 border-background ${
              presence?.status === "online" ? "bg-primary" :
              presence?.status === "away" ? "bg-yellow-500" : "bg-muted-foreground/40"
            }`}
          />
        </div>

        <button
          onClick={onOpen}
          disabled={!member.monitoring_consent}
          className={`flex-1 min-w-0 text-left ${member.monitoring_consent ? "hover:opacity-80" : "cursor-default"}`}
        >
          <div className="font-medium text-sm truncate">{member.user?.display_name}</div>
          <div className="text-xs text-muted-foreground truncate">
            {member.monitoring_consent
              ? todayScreenTime != null
                ? `Today: ${formatMinutes(todayScreenTime)} · tap to view`
                : "Loading usage…"
              : "Not sharing usage data"}
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <ConsentBadge status={member.monitoring_consent ? "sharing" : "not_sharing"} className="hidden sm:inline-flex" />
          <Button
            variant="ghost"
            size="sm"
            className="text-xs h-7 px-2"
            onClick={onToggleConsent}
          >
            {member.monitoring_consent ? "Revoke" : "Grant"}
          </Button>
        </div>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Individual Member Detail — re-verifies consent, renders the same wellbeing
// view the member sees themselves, plus task-window app attribution.
// ---------------------------------------------------------------------------
function MemberDetail({
  member,
  onBack,
  usage,
  tasks,
  watchlist,
}: {
  member: TeamMember;
  onBack: () => void;
  usage?: { snapshot: any; apps: any[]; weekly: any[] };
  tasks: any[];
  watchlist: string[];
}) {
  const [tab, setTab] = useState<"wellbeing" | "tasks">("wellbeing");

  if (!usage) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" onClick={onBack} className="gap-1">
          <ArrowLeft className="size-4" /> Back
        </Button>
        <Card className="p-8 text-center text-sm text-muted-foreground">
          No usage data available for this member yet.
        </Card>
      </div>
    );
  }

  const snap = usage.snapshot;
  const topApps = [...usage.apps].sort((a, b) => b.time_used_today_minutes - a.time_used_today_minutes);
  const maxAppMins = topApps[0]?.time_used_today_minutes ?? 1;
  const pieData = topApps.map((a) => ({ name: a.app_name, value: a.time_used_today_minutes }));
  const weeklyData = usage.weekly.map((w: any, i: number) => ({
    day: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][i],
    minutes: w.total_screen_time_minutes,
  }));

  // Overdue/missed tasks with watchlist app attribution
  const overdueTasks = tasks.filter((t) =>
    t.status === "overdue" || (t.due_date && isPast(parseISO(t.due_date)) && t.status !== "completed")
  );

  return (
    <div className="space-y-4">
      <Button variant="ghost" size="sm" onClick={onBack} className="gap-1">
        <ArrowLeft className="size-4" /> Back to members
      </Button>

      {/* Header with live consent re-verification */}
      <Card className="p-4">
        <div className="flex items-center gap-3">
          <Avatar className="size-12">
            <AvatarFallback className="bg-primary/15 text-primary">
              {initials(member.user?.display_name ?? "?")}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <div className="font-semibold">{member.user?.display_name}</div>
            <div className="text-xs text-muted-foreground">{member.user?.email}</div>
          </div>
          <ConsentBadge status="sharing" />
        </div>
        <div className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
          <ShieldCheck className="size-3.5 text-primary" />
          Live consent verified · Revocation instantly hides this view
        </div>
      </Card>

      <Tabs value={tab} onValueChange={(v) => setTab(v as "wellbeing" | "tasks")}>
        <TabsList className="w-full">
          <TabsTrigger value="wellbeing" className="flex-1">Wellbeing</TabsTrigger>
          <TabsTrigger value="tasks" className="flex-1">Tasks &amp; attribution</TabsTrigger>
        </TabsList>

        <TabsContent value="wellbeing" className="mt-4 space-y-3">
          <div className="grid grid-cols-3 gap-2">
            <Card className="p-2.5 sm:p-3">
              <div className="flex items-center gap-1.5 text-muted-foreground text-[11px] sm:text-xs">
                <Smartphone className="size-3" /> Screen
              </div>
              <div className="text-lg sm:text-xl font-semibold tabular-nums">{formatMinutes(snap.screen_time_minutes)}</div>
            </Card>
            <Card className="p-2.5 sm:p-3">
              <div className="flex items-center gap-1.5 text-muted-foreground text-[11px] sm:text-xs">
                <Unlock className="size-3" /> Unlocks
              </div>
              <div className="text-lg sm:text-xl font-semibold tabular-nums">{snap.unlock_count}</div>
            </Card>
            <Card className="p-2.5 sm:p-3">
              <div className="flex items-center gap-1.5 text-muted-foreground text-[11px] sm:text-xs">
                <Timer className="size-3" /> On
              </div>
              <div className="text-lg sm:text-xl font-semibold tabular-nums">{formatMinutes(snap.screen_on_minutes)}</div>
            </Card>
          </div>

          {/* Top apps */}
          <Card className="p-4">
            <div className="text-sm font-semibold mb-3">Most used applications</div>
            <div className="space-y-2.5">
              {topApps.map((a, i) => (
                <div key={a.id}>
                  <div className="flex items-center justify-between text-sm mb-1">
                    <span className="font-medium flex items-center gap-2">
                      <span className="size-2.5 rounded-sm" style={{ background: PIE_COLORS[i % PIE_COLORS.length] }} />
                      {a.app_name}
                      {watchlist.includes(a.app_name) && (
                        <Badge variant="outline" className="text-[10px] text-amber-600 border-amber-400">watchlist</Badge>
                      )}
                    </span>
                    <span className="text-muted-foreground tabular-nums">
                      {formatMinutes(a.time_used_today_minutes)} · {a.launch_count}×
                    </span>
                  </div>
                  <Progress value={(a.time_used_today_minutes / maxAppMins) * 100} className="h-1.5" />
                </div>
              ))}
            </div>
          </Card>

          {/* Pie + weekly */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Card className="p-3">
              <div className="text-sm font-semibold mb-2">App split</div>
              <div className="h-40">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={30} outerRadius={60} paddingAngle={2}>
                      {pieData.map((_, i) => (
                        <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v: number) => formatMinutes(v)} contentStyle={{ fontSize: "12px", borderRadius: "8px" }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </Card>
            <Card className="p-3">
              <div className="text-sm font-semibold mb-2">Weekly screen time</div>
              <div className="h-40">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weeklyData} margin={{ top: 5, right: 5, bottom: 0, left: -25 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="day" tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                    <YAxis tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                    <Tooltip formatter={(v: number) => formatMinutes(v)} contentStyle={{ fontSize: "12px", borderRadius: "8px" }} cursor={{ fill: "var(--muted)" }} />
                    <Bar dataKey="minutes" fill="var(--primary)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          <p className="text-xs text-muted-foreground text-center">
            Read-only · Admin cannot modify this member&apos;s device settings or usage data.
          </p>
        </TabsContent>

        <TabsContent value="tasks" className="mt-4 space-y-3">
          {/* Missed-task app attribution */}
          {overdueTasks.length > 0 && (
            <Card className="p-4 border-amber-300/50 bg-amber-50/30 dark:bg-amber-950/10">
              <div className="flex items-center gap-2 mb-3">
                <AlertTriangle className="size-4 text-amber-600" />
                <div className="text-sm font-semibold">Missed task app attribution</div>
              </div>
              <div className="space-y-3">
                {overdueTasks.map((t) => (
                  <MissedTaskAttribution
                    key={t.id}
                    task={t}
                    apps={topApps}
                    watchlist={watchlist}
                  />
                ))}
              </div>
            </Card>
          )}

          {/* Full task history for this member */}
          <div>
            <div className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-2">
              {member.user?.display_name}&apos;s task history
            </div>
            <div className="space-y-2">
              {tasks.map((t) => (
                <Card key={t.id} className="p-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className={`text-sm font-medium ${t.status === "completed" ? "line-through text-muted-foreground" : ""}`}>
                        {t.title}
                      </div>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        Due {formatSmartDueDate(t.due_date)} · {t.assignment_mode === "open" ? "self-claimed" : "admin-assigned"}
                        {t.completed_at && ` · completed ${formatTimeAgo(t.completed_at)}`}
                      </div>
                    </div>
                    {t.status === "completed" ? (
                      <Badge variant="secondary" className="gap-1">
                        <CheckCircle2 className="size-3" /> Done
                      </Badge>
                    ) : t.status === "overdue" || (t.due_date && isPast(parseISO(t.due_date))) ? (
                      <Badge variant="destructive" className="gap-1">
                        <Clock className="size-3" /> Overdue
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="gap-1">
                        <Loader2 className="size-3" /> {t.working_on_it ? "Working" : "Pending"}
                      </Badge>
                    )}
                  </div>
                </Card>
              ))}
              {tasks.length === 0 && (
                <Card className="p-6 text-center text-sm text-muted-foreground">
                  No tasks assigned to this member.
                </Card>
              )}
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Missed-task app attribution (Section 34) — fetches AI insight grounded in
// the consenting member's actual usage during the task window.
// ---------------------------------------------------------------------------
function MissedTaskAttribution({
  task,
  apps,
  watchlist,
}: {
  task: any;
  apps: any[];
  watchlist: string[];
}) {
  const [insight, setInsight] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const watchlistUsage = apps.filter((a) => watchlist.includes(a.app_name));
  const totalWatchlistMins = watchlistUsage.reduce((s, a) => s + a.time_used_today_minutes, 0);

  const fetchInsight = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/ai/missed-task", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taskTitle: task.title,
          dueDate: task.due_date,
          watchlistApps: watchlistUsage.map((a) => ({ app: a.app_name, minutes: a.time_used_today_minutes })),
          totalWatchlistMinutes: totalWatchlistMins,
        }),
      });
      const data = await res.json();
      setInsight(data.note);
    } catch {
      setInsight("Unable to generate insight. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-md border border-amber-300/40 bg-card p-3">
      <div className="font-medium text-sm">{task.title}</div>
      <div className="text-xs text-muted-foreground mb-2">
        Was due {formatSmartDueDate(task.due_date)}
      </div>
      <div className="flex flex-wrap gap-1.5 mb-2">
        {watchlistUsage.map((a) => (
          <Badge key={a.id} variant="outline" className="text-[10px]">
            {a.app_name}: {formatMinutes(a.time_used_today_minutes)}
          </Badge>
        ))}
      </div>
      {totalWatchlistMins > 0 && (
        <p className="text-xs text-muted-foreground mb-2">
          Total watchlist time today: <span className="font-medium text-foreground">{formatMinutes(totalWatchlistMins)}</span>
        </p>
      )}
      {!insight ? (
        <Button size="sm" variant="secondary" onClick={fetchInsight} disabled={loading} className="h-7 text-xs">
          {loading ? (
            <><Loader2 className="size-3 mr-1 animate-spin" /> Analyzing…</>
          ) : (
            <><Sparkles className="size-3 mr-1" /> Generate AI insight</>
          )}
        </Button>
      ) : (
        <div className="rounded-md bg-muted/60 p-2.5 text-xs leading-relaxed">
          <div className="flex items-center gap-1.5 text-primary font-medium mb-1">
            <Sparkles className="size-3" /> AI insight
          </div>
          {insight}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Admin Task Completion History — filterable table
// ---------------------------------------------------------------------------
function AdminTaskHistory() {
  const tasks = useSyncTask((s) => s.tasks);
  const teamMembers = useSyncTask((s) => s.teamMembers);
  const [filter, setFilter] = useState<"all" | "completed" | "overdue">("all");

  const history = useMemo(() => {
    const sorted = [...tasks].sort((a, b) =>
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
    if (filter === "completed") return sorted.filter((t) => t.status === "completed");
    if (filter === "overdue") return sorted.filter((t) => t.status === "overdue" || (t.due_date && isPast(parseISO(t.due_date)) && t.status !== "completed"));
    return sorted;
  }, [tasks, filter]);

  const findUser = (id: string | null) => teamMembers.find((m) => m.user_id === id)?.user;

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
          Task completion history
        </h2>
        <div className="flex gap-1">
          {(["all", "completed", "overdue"] as const).map((f) => (
            <Button
              key={f}
              size="sm"
              variant={filter === f ? "default" : "outline"}
              className="h-7 text-xs capitalize"
              onClick={() => setFilter(f)}
            >
              {f}
            </Button>
          ))}
        </div>
      </div>
      <Card className="p-0 overflow-hidden">
        <ScrollArea className="h-80">
          <div className="divide-y divide-border">
            {history.length === 0 && (
              <div className="p-6 text-sm text-muted-foreground text-center">No tasks match this filter.</div>
            )}
            {history.map((t) => {
              const assignee = findUser(t.assigned_to);
              const creator = findUser(t.created_by);
              return (
                <div key={t.id} className="p-3 flex items-center gap-3">
                  <div className={`size-2 rounded-full shrink-0 ${
                    t.status === "completed" ? "bg-primary" :
                    t.status === "overdue" || (t.due_date && isPast(parseISO(t.due_date))) ? "bg-destructive" : "bg-yellow-500"
                  }`} />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium truncate">{t.title}</div>
                    <div className="text-xs text-muted-foreground">
                      {creator?.display_name ?? "—"} → {assignee?.display_name ?? "unclaimed"} · Due {formatSmartDueDate(t.due_date)}
                      {t.completed_at && ` · Completed ${formatTimeAgo(t.completed_at)}`}
                    </div>
                  </div>
                  <Badge variant="outline" className="text-[10px] capitalize shrink-0">
                    {t.assignment_mode === "open" ? "self-claimed" : "assigned"}
                  </Badge>
                </div>
              );
            })}
          </div>
        </ScrollArea>
      </Card>
    </div>
  );
}
