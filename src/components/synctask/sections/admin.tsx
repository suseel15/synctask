"use client";

import { useState, useMemo } from "react";
import { useSyncTask } from "@/lib/store";
import { cn } from "@/lib/utils";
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
import { CreateTaskSheet } from "@/components/synctask/create-task-sheet";
import { formatMinutes, formatSmartDueDate, formatTimeAgo } from "@/lib/due-date";
import {
  PieChart, Pie, Cell, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid,
} from "recharts";
import {
  ArrowLeft, CheckCircle2, Clock, Search, ShieldCheck, ShieldOff,
  Smartphone, Unlock, Timer, AlertTriangle, Loader2, Sparkles,
  UserPlus, ListChecks,
} from "lucide-react";
import { isPast, parseISO } from "date-fns";
import type { TeamMember } from "@/types";
import { toast } from "sonner";

const PIE_COLORS = ["#10B981", "#06B6D4", "#F59E0B", "#EF4444", "#8B5CF6", "#EC4899", "#14B8A6"];

function initials(name: string) {
  return name.split(" ").map((w) => w[0]).slice(0, 2).join("");
}

// ---------------------------------------------------------------------------
// Admin Dashboard — three sub-tabs:
//   • Workload  — open pool, team status, summary stats
//   • Health    — member selector + consent-gated individual detail view
//   • History   — task completion history (tap a name → deep-link to Health)
// ---------------------------------------------------------------------------
type AdminTab = "workload" | "health" | "history";

export function AdminSection() {
  const teamMembers = useSyncTask((s) => s.teamMembers);
  const tasks = useSyncTask((s) => s.tasks);
  const memberUsage = useSyncTask((s) => s.memberUsage);
  const setConsent = useSyncTask((s) => s.setMonitoringConsent);
  const watchlistApps = useSyncTask((s) => s.team?.watchlist_apps ?? ["WhatsApp", "Instagram", "YouTube"]);

  const [tab, setTab] = useState<AdminTab>("workload");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  // Deep-link handler — called from Task History when admin taps a member name.
  // Switches to the Health tab and opens the detail view for that member
  // (subject to live consent re-verification inside MemberDetail).
  const openMemberHealth = (memberId: string) => {
    const m = teamMembers.find((x) => x.user_id === memberId);
    if (!m) return;
    if (!m.monitoring_consent) {
      toast.info(`${m.user?.display_name} is not sharing usage data.`);
      return;
    }
    setSelectedId(memberId);
    setTab("health");
  };

  // Selected member is derived from current teamMembers so consent changes
  // (e.g. revoked while detail view is open) reflect instantly — no stale copy.
  const selected = selectedId ? teamMembers.find((m) => m.user_id === selectedId) : null;
  const selectedConsent = selected?.monitoring_consent ?? false;

  // ── Health tab → can render either the selector list OR the detail view
  if (tab === "health" && selected && selectedConsent) {
    return (
      <div className="space-y-4">
        <SubTabHeader
          active="health"
          onTab={setTab}
          onBackToHealthList={() => setSelectedId(null)}
        />
        <MemberDetail
          member={selected}
          onBack={() => setSelectedId(null)}
          usage={memberUsage[selected.user_id]}
          tasks={tasks.filter((t) => t.assigned_to === selected.user_id)}
          watchlist={watchlistApps}
        />
      </div>
    );
  }

  // Consent was revoked while detail was open → show the gate
  if (tab === "health" && selected && !selectedConsent) {
    return (
      <div className="space-y-4">
        <SubTabHeader
          active="health"
          onTab={setTab}
          onBackToHealthList={() => setSelectedId(null)}
        />
        <Card className="p-8 text-center">
          <ShieldOff className="size-10 text-muted-foreground mx-auto mb-3" />
          <h2 className="text-lg font-semibold">This member is no longer sharing usage data</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Consent was revoked since you opened this view. You can still see {selected.user?.display_name}&apos;s task status on the Workload tab.
          </p>
          <Button className="mt-4" onClick={() => setSelectedId(null)}>Back to member list</Button>
        </Card>
      </div>
    );
  }

  // ── Default: render the tabbed dashboard
  return (
    <div className="space-y-4">
      <SectionHeader
        title="Admin Dashboard"
        subtitle="Team oversight — usage views are consent-gated."
        // Admin-only entry point for assigning tasks. Opens the same
        // CreateTaskSheet used elsewhere, but contextualised for the admin
        // flow (label says "Assign task" with a UserPlus icon).
        action={<CreateTaskSheet triggerLabel="Assign task" />}
      />

      <SubTabs active={tab} onTab={setTab} />

      {tab === "workload" && (
        <>
          <AdminSummaryStats />
          {/* ── Per-member assign panel ──
              Lists every active member with their current workload + a
              one-tap "Assign" button that opens CreateTaskSheet pre-scoped
              to that member. This is the primary admin action requested
              by the spec: "admin assigns task for team members". */}
          <AdminAssignPanel onOpenMember={openMemberHealth} />
          <AdminOpenPool onOpenMember={openMemberHealth} />
        </>
      )}

      {tab === "health" && (
        <HealthMemberSelector
          query={query}
          setQuery={setQuery}
          onOpenMember={(id) => setSelectedId(id)}
          onToggleConsent={(memberId, current) => {
            if (current) {
              setConsent(memberId, false);
              toast.success("Monitoring revoked");
            }
            // Admins cannot grant consent on a member's behalf — only revoke.
          }}
        />
      )}

      {tab === "history" && (
        <AdminTaskHistory onOpenMember={openMemberHealth} />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Admin Assign Panel — primary entry point for "admin assigns a task to a
// team member". Shows every active member (excluding the admin themselves)
// with their current workload, # of open tasks, and a per-row "Assign"
// button that opens CreateTaskSheet pre-scoped to that member.
// ---------------------------------------------------------------------------
function AdminAssignPanel({ onOpenMember }: { onOpenMember: (id: string) => void }) {
  const teamMembers = useSyncTask((s) => s.teamMembers);
  const tasks = useSyncTask((s) => s.tasks);
  const presence = useSyncTask((s) => s.presence);

  const members = teamMembers.filter((m) => m.role === "member" && m.status === "active");

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
          <ListChecks className="size-3.5" />
          Assign tasks
        </h2>
        <Badge variant="secondary">{members.length} members</Badge>
      </div>

      {members.length === 0 ? (
        <Card className="p-6 text-center text-sm text-muted-foreground">
          No active members to assign tasks to.
        </Card>
      ) : (
        <div className="space-y-2">
          {members.map((m) => {
            // Count this member's currently-open tasks (assigned, not completed)
            const openTasks = tasks.filter(
              (t) => t.assigned_to === m.user_id && t.status !== "completed"
            );
            const working = openTasks.some((t) => t.working_on_it);
            const p = presence[m.user_id];
            const workloadLabel = openTasks.length === 0
              ? "Free"
              : working
                ? `Working · ${openTasks.length} open`
                : `Busy · ${openTasks.length} open`;

            return (
              <Card key={m.id} className="p-3">
                <div className="flex items-center gap-3">
                  {/* Avatar with presence dot */}
                  <button
                    onClick={() => onOpenMember(m.user_id)}
                    className="relative shrink-0"
                    aria-label={`Open ${m.user?.display_name}'s monitoring`}
                    disabled={!m.monitoring_consent}
                  >
                    <Avatar className="size-10">
                      <AvatarFallback className="bg-primary/15 text-primary text-xs">
                        {initials(m.user?.display_name ?? "?")}
                      </AvatarFallback>
                    </Avatar>
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 size-3 rounded-full border-2 border-background ${
                        p?.status === "online" ? "bg-primary" :
                        p?.status === "away" ? "bg-yellow-500" : "bg-muted-foreground/40"
                      }`}
                    />
                  </button>

                  {/* Name + workload summary */}
                  <button
                    onClick={() => onOpenMember(m.user_id)}
                    disabled={!m.monitoring_consent}
                    className="flex-1 min-w-0 text-left"
                  >
                    <div className="font-medium text-sm truncate">{m.user?.display_name}</div>
                    <div className="text-xs text-muted-foreground flex items-center gap-1.5">
                      <span
                        className={cn(
                          "size-1.5 rounded-full",
                          openTasks.length === 0 ? "bg-primary" : working ? "bg-yellow-500" : "bg-orange-500"
                        )}
                      />
                      {workloadLabel}
                    </div>
                  </button>

                  {/* Per-member Assign button — opens CreateTaskSheet
                      pre-scoped to this member. */}
                  <CreateTaskSheet
                    presetAssignedTo={m.user_id}
                    triggerLabel="Assign"
                    triggerVariant="outline"
                    triggerSize="sm"
                    triggerClassName="h-8 px-3 text-xs shrink-0 gap-1"
                  />
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sub-tab navigation — Workload | Health | History
// ---------------------------------------------------------------------------
function SubTabs({ active, onTab }: { active: AdminTab; onTab: (t: AdminTab) => void }) {
  const teamMembers = useSyncTask((s) => s.teamMembers);
  const sharingCount = teamMembers.filter((m) => m.role === "member" && m.monitoring_consent).length;

  const tabs: { key: AdminTab; label: string; badge?: string }[] = [
    { key: "workload",  label: "Workload" },
    { key: "health", label: "Monitoring", badge: String(sharingCount) },
    { key: "history",   label: "History" },
  ];

  return (
    <div className="grid grid-cols-3 gap-1 p-1 bg-muted/60 rounded-lg">
      {tabs.map((t) => (
        <button
          key={t.key}
          onClick={() => onTab(t.key)}
          className={cn(
            "flex items-center justify-center gap-1.5 h-9 px-2 rounded-md text-xs font-medium transition-colors",
            active === t.key
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          )}
          aria-current={active === t.key ? "page" : undefined}
        >
          {t.label}
          {t.badge && (
            <span className={cn(
              "text-[10px] tabular-nums px-1.5 py-0.5 rounded-full",
              active === t.key ? "bg-primary/15 text-primary" : "bg-muted-foreground/15"
            )}>
              {t.badge}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

// Header shown above MemberDetail — keeps the sub-tab nav reachable so the
// admin can jump to Workload/History without first hitting "Back".
function SubTabHeader({
  active,
  onTab,
  onBackToHealthList,
}: {
  active: AdminTab;
  onTab: (t: AdminTab) => void;
  onBackToHealthList: () => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <Button variant="ghost" size="sm" onClick={onBackToHealthList} className="gap-1">
        <ArrowLeft className="size-4" /> Members
      </Button>
      <div className="flex-1">
        <SubTabs active={active} onTab={onTab} />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Health member selector — extracted so the empty/loading states are
// explicit per Section 4 of the spec.
// ---------------------------------------------------------------------------
function HealthMemberSelector({
  query,
  setQuery,
  onOpenMember,
  onToggleConsent,
}: {
  query: string;
  setQuery: (q: string) => void;
  onOpenMember: (id: string) => void;
  onToggleConsent: (memberId: string, currentConsent: boolean) => void;
}) {
  const teamMembers = useSyncTask((s) => s.teamMembers);
  const memberUsage = useSyncTask((s) => s.memberUsage);

  const filtered = teamMembers.filter((m) =>
    m.role === "member" &&
    m.user?.display_name.toLowerCase().includes(query.toLowerCase())
  );
  const sharingMembers = filtered.filter((m) => m.monitoring_consent);

  return (
    <div className="space-y-3">
      {/* Search bar */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
        <Input
          placeholder="Search members…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="pl-9"
        />
      </div>

      {/* Empty state — no members sharing at all */}
      {sharingMembers.length === 0 && (
        <Card className="p-8 text-center">
          <ShieldOff className="size-10 text-muted-foreground mx-auto mb-3" />
          <h2 className="text-base font-semibold">No members are currently sharing usage data</h2>
          <p className="text-sm text-muted-foreground mt-1 max-w-sm mx-auto">
            Each team member must opt in from their Profile → Privacy &amp; usage tracking. Once a member grants consent, their monitoring view will appear here.
          </p>
        </Card>
      )}

      {/* Member list */}
      {filtered.length > 0 && (
        <div className="space-y-2">
          {filtered.map((m) => (
            <MemberRow
              key={m.id}
              member={m}
              todayScreenTime={
                m.monitoring_consent ? memberUsage[m.user_id]?.snapshot.screen_time_minutes : null
              }
              onOpen={() => onOpenMember(m.user_id)}
              onToggleConsent={() => onToggleConsent(m.id, m.monitoring_consent)}
            />
          ))}
        </div>
      )}

      {filtered.length === 0 && query && (
        <Card className="p-6 text-center text-sm text-muted-foreground">
          No members match &ldquo;{query}&rdquo;.
        </Card>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Admin Open Pool — shown on the Workload tab so the admin can see what's
// unclaimed and quickly jump to a member's health view if relevant.
// ---------------------------------------------------------------------------
function AdminOpenPool({ onOpenMember }: { onOpenMember: (id: string) => void }) {
  const tasks = useSyncTask((s) => s.tasks);
  const teamMembers = useSyncTask((s) => s.teamMembers);
  const openPool = tasks.filter((t) => t.assignment_mode === "open" && !t.assigned_to);
  const findUser = (id: string | null) => teamMembers.find((m) => m.user_id === id)?.user;

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-semibold">Open task pool</h2>
        <Badge variant="secondary">{openPool.length} unclaimed</Badge>
      </div>
      {openPool.length === 0 ? (
        <p className="text-sm text-muted-foreground">No tasks waiting to be claimed.</p>
      ) : (
        <div className="space-y-2">
          {openPool.slice(0, 5).map((t) => {
            const creator = findUser(t.created_by);
            return (
              <div key={t.id} className="flex items-center gap-2 text-sm">
                <div className="size-1.5 rounded-full bg-primary shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="font-medium truncate">{t.title}</div>
                  <div className="text-xs text-muted-foreground">
                    Created by{" "}
                    <button
                      onClick={() => creator && onOpenMember(creator.id)}
                      className="text-primary hover:underline"
                      disabled={!teamMembers.find((m) => m.user_id === creator?.id)?.monitoring_consent}
                    >
                      {creator?.display_name ?? "—"}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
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
          {member.monitoring_consent && (
            <Button
              variant="ghost"
              size="sm"
              className="text-xs h-7 px-2 text-destructive hover:text-destructive"
              onClick={onToggleConsent}
              title="Revoke monitoring (admin override)"
            >
              Revoke
            </Button>
          )}
          {/* Admins cannot grant consent on a member's behalf — only the member
              can opt in from their Profile → Privacy & usage tracking. */}
        </div>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Individual Member Detail — re-verifies consent, renders the same health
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
  const [tab, setTab] = useState<"health" | "tasks">("health");

  if (!usage) {
    return (
      <Card className="p-8 text-center text-sm text-muted-foreground">
        No usage data available for this member yet.
      </Card>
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
      {/* Header with live consent re-verification (Section 33 — defense in depth) */}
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

      <Tabs value={tab} onValueChange={(v) => setTab(v as "health" | "tasks")}>
        <TabsList className="w-full">
          <TabsTrigger value="health" className="flex-1">Monitoring</TabsTrigger>
          <TabsTrigger value="tasks" className="flex-1">Tasks &amp; attribution</TabsTrigger>
        </TabsList>

        <TabsContent value="health" className="mt-4 space-y-3">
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
                    memberUserId={member.user_id}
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
  memberUserId,
}: {
  task: any;
  apps: any[];
  watchlist: string[];
  memberUserId?: string;
}) {
  const [insight, setInsight] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const watchlistUsage = apps.filter((a) => watchlist.includes(a.app_name));
  const totalWatchlistMins = watchlistUsage.reduce((s, a) => s + a.time_used_today_minutes, 0);

  const fetchInsight = async () => {
    setLoading(true);
    try {
      // In LIVE MODE, pull the session token from Supabase so the server
      // can re-verify admin status + member consent before fetching usage
      // rows. In DEMO MODE the token is null and the route falls back to
      // the body's watchlistApps/totalWatchlistMinutes.
      let authHeader: Record<string, string> = { "Content-Type": "application/json" };
      try {
        const { browserSupabase } = await import("@/lib/supabase/client");
        if (browserSupabase) {
          const { data: sess } = await browserSupabase.auth.getSession();
          const token = sess.session?.access_token;
          if (token) authHeader = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };
        }
      } catch { /* demo mode */ }

      const res = await fetch("/api/ai/missed-task", {
        method: "POST",
        headers: authHeader,
        body: JSON.stringify({
          taskTitle: task.title,
          taskCreatedAt: task.created_at,   // Addition 3 — scope window from creation
          taskDueDate: task.due_date,        // → to due date (or now if still overdue)
          memberUserId,                      // LIVE MODE: server fetches usage rows
          // Demo-mode fallback (server ignores when memberUserId is set):
          watchlistApps: watchlistUsage.map((a) => ({ app: a.app_name, minutes: a.time_used_today_minutes })),
          totalWatchlistMinutes: totalWatchlistMins,
        }),
      });
      const data = await res.json();
      setInsight(data.note ?? data.error ?? "Unable to generate insight.");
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
        Was due {formatSmartDueDate(task.due_date)} · usage window: {formatSmartDueDate(task.created_at)} → {task.due_date ? formatSmartDueDate(task.due_date) : "now"}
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
// Admin Task Completion History — filterable table.
// Tapping an assignee's name deep-links into /admin/team/health/[memberId]
// (subject to live consent re-verification inside the detail view).
// ---------------------------------------------------------------------------
function AdminTaskHistory({ onOpenMember }: { onOpenMember: (id: string) => void }) {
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
  const findMember = (id: string | null) => teamMembers.find((m) => m.user_id === id);

  // Render a name as a button if the member is sharing, plain text otherwise.
  const NameChip = ({ id, fallback }: { id: string | null; fallback: string }) => {
    const u = findUser(id);
    const m = findMember(id);
    if (!u || !m) return <span>{fallback}</span>;
    if (m.monitoring_consent) {
      return (
        <button
          onClick={() => onOpenMember(u.id)}
          className="text-primary hover:underline"
          title={`View ${u.display_name}'s monitoring`}
        >
          {u.display_name}
        </button>
      );
    }
    return <span title="Not sharing usage data" className="text-muted-foreground">{u.display_name}</span>;
  };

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
              return (
                <div key={t.id} className="p-3 flex items-center gap-3">
                  <div className={`size-2 rounded-full shrink-0 ${
                    t.status === "completed" ? "bg-primary" :
                    t.status === "overdue" || (t.due_date && isPast(parseISO(t.due_date))) ? "bg-destructive" : "bg-yellow-500"
                  }`} />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium truncate">{t.title}</div>
                    <div className="text-xs text-muted-foreground">
                      <NameChip id={t.created_by} fallback="—" />
                      <span className="mx-1">→</span>
                      {assignee ? <NameChip id={t.assigned_to} fallback="unclaimed" /> : <span>unclaimed</span>}
                      <span className="mx-1">·</span>
                      Due {formatSmartDueDate(t.due_date)}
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
