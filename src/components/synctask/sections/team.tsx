"use client";

import { useMemo } from "react";
import { useSyncTask } from "@/lib/store";
import { SectionHeader } from "@/components/synctask/section-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { TaskCard } from "@/components/synctask/task-card";
import { ConsentBadge } from "@/components/synctask/consent-badge";
import { CreateTaskSheet } from "@/components/synctask/create-task-sheet";
import { CreateTeamSheet } from "@/components/synctask/create-team-sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ActivityTimeline } from "@/components/synctask/activity-timeline";
import { formatTimeAgo } from "@/lib/due-date";
import { Circle, Loader2, UserCheck, Users2, Users, ShieldCheck } from "lucide-react";
import type { TeamMember, WorkloadStatus } from "@/types";

function initials(name: string) {
  return name.split(" ").map((w) => w[0]).slice(0, 2).join("");
}

function computeWorkload(member: TeamMember, tasks: { assigned_to: string | null; status: string; working_on_it: boolean }[]): WorkloadStatus {
  const memberTasks = tasks.filter(
    (t) => t.assigned_to === member.user_id && t.status !== "completed"
  );
  if (memberTasks.length === 0) return "free";
  if (memberTasks.some((t) => t.working_on_it)) return "working";
  return "busy";
}

function WorkloadColumn({
  title,
  status,
  members,
  accent,
}: {
  title: string;
  status: WorkloadStatus;
  members: TeamMember[];
  accent: string;
}) {
  // Subscribe reactively so the presence dot updates when members go online/offline.
  const presence = useSyncTask((s) => s.presence);
  return (
    <Card className="p-3 flex-1 min-w-0">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-1.5">
          <span className={`size-2 rounded-full ${accent}`} />
          <span className="text-xs font-semibold uppercase tracking-wide">{title}</span>
        </div>
        <span className="text-xs text-muted-foreground tabular-nums">{members.length}</span>
      </div>
      <div className="space-y-2">
        {members.length === 0 ? (
          <p className="text-xs text-muted-foreground py-3 text-center">No one</p>
        ) : (
          members.map((m) => {
            const p = presence[m.user_id];
            return (
              <div key={m.id} className="rounded-md border border-border p-2 bg-card">
                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Avatar className="size-8">
                      <AvatarFallback className="text-[10px] bg-primary/15 text-primary">
                        {initials(m.user?.display_name ?? "?")}
                      </AvatarFallback>
                    </Avatar>
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-background ${
                        p?.status === "online" ? "bg-primary" :
                        p?.status === "away" ? "bg-yellow-500" : "bg-muted-foreground/40"
                      }`}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium truncate">{m.user?.display_name}</div>
                    <div className="text-xs text-muted-foreground">
                      {p ? `Last seen ${formatTimeAgo(p.last_seen)}` : "—"}
                    </div>
                  </div>
                </div>
                <div className="mt-1.5">
                  {status === "free" && <ConsentBadge status={m.monitoring_consent ? "sharing" : "not_sharing"} />}
                  {status === "working" && (
                    <Badge variant="secondary" className="text-[10px] gap-1">
                      <Loader2 className="size-2.5 animate-spin" /> Working on it
                    </Badge>
                  )}
                  {status === "busy" && (
                    <Badge variant="outline" className="text-[10px] gap-1">
                      <Circle className="size-2.5 fill-current" /> Assigned
                    </Badge>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </Card>
  );
}

export function TeamSection() {
  const tasks = useSyncTask((s) => s.tasks);
  const team = useSyncTask((s) => s.team);
  const teamMembers = useSyncTask((s) => s.teamMembers);
  const setSection = useSyncTask((s) => s.setSection);

  // Hook-safe: derive everything up-front, even when we early-return.
  const board = useMemo(() => {
    const result: Record<WorkloadStatus, TeamMember[]> = { free: [], working: [], busy: [] };
    for (const m of teamMembers) {
      if (m.role === "admin") continue;
      result[computeWorkload(m, tasks)].push(m);
    }
    return result;
  }, [teamMembers, tasks]);

  const openPool = tasks.filter((t) => t.assignment_mode === "open" && !t.assigned_to && t.status !== "completed");

  // ── Empty state: no team yet ──
  // This is the primary entry point for admins who just signed up. Shows a
  // friendly prompt to create their first team. The CreateTeamSheet is also
  // reachable from Profile → Working Mode → "Team" toggle when no team exists.
  if (!team) {
    return (
      <div className="space-y-4">
        <SectionHeader
          title="Team"
          subtitle="No team yet"
        />
        <Card className="p-6 text-center space-y-3">
          <div className="size-12 rounded-full bg-primary/15 text-primary grid place-items-center mx-auto">
            <Users className="size-6" />
          </div>
          <div>
            <h2 className="text-base font-semibold">Create your first team</h2>
            <p className="text-sm text-muted-foreground mt-1 max-w-sm mx-auto">
              Teams let you assign tasks to members, monitor wellbeing (with consent), and see live workload across everyone you work with.
            </p>
          </div>
          <div className="flex flex-col gap-2 pt-1">
            <CreateTeamSheet
              triggerLabel="Create team"
              triggerVariant="default"
              triggerSize="default"
              triggerClassName="w-full h-11"
              onCreated={() => setSection("team")}
            />
            <p className="text-xs text-muted-foreground">
              You will be the team admin. Members you invite must grant Android Usage Access before they can join.
            </p>
          </div>
        </Card>

        {/* What you get card */}
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-3">
            <ShieldCheck className="size-4 text-primary" />
            <h3 className="text-sm font-semibold">What you get with a team</h3>
          </div>
          <ul className="text-xs space-y-2 text-foreground/80">
            <li className="flex items-start gap-2">
              <span className="size-1.5 rounded-full bg-primary mt-1.5 shrink-0" />
              <span><strong>Workload board</strong> — see who&apos;s Free, Working, or Busy at a glance.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="size-1.5 rounded-full bg-primary mt-1.5 shrink-0" />
              <span><strong>Open task pool</strong> — drop unassigned tasks anyone can claim.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="size-1.5 rounded-full bg-primary mt-1.5 shrink-0" />
              <span><strong>Consent-gated Monitoring views</strong> — members opt in to share usage; you can revoke anytime.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="size-1.5 rounded-full bg-primary mt-1.5 shrink-0" />
              <span><strong>AI missed-task attribution</strong> — grounded in real UsageStatsManager data, never causation claims.</span>
            </li>
          </ul>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <SectionHeader
        title={team?.name ?? "Team"}
        subtitle={`${teamMembers.filter((m) => m.role === "member").length} members`}
        action={<CreateTaskSheet />}
      />

      {/* Workload board */}
      <div>
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-2">
          Team workload
        </h2>
        <div className="flex gap-2 overflow-x-auto no-scrollbar">
          <WorkloadColumn title="Free" status="free" members={board.free} accent="bg-primary" />
          <WorkloadColumn title="Working" status="working" members={board.working} accent="bg-yellow-500" />
          <WorkloadColumn title="Busy" status="busy" members={board.busy} accent="bg-orange-500" />
        </div>
      </div>

      {/* Open task pool */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
            <Users2 className="size-3.5" />
            Open task pool
          </h2>
          <Badge variant="secondary">{openPool.length}</Badge>
        </div>
        {openPool.length === 0 ? (
          <Card className="p-6 text-center text-sm text-muted-foreground">
            No tasks waiting to be claimed.
          </Card>
        ) : (
          <div className="space-y-2">
            {openPool.map((t) => (
              <TaskCard key={t.id} task={t} />
            ))}
          </div>
        )}
      </div>

      {/* Activity feed */}
      <div>
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-2">
          Team activity
        </h2>
        <ActivityTimeline limit={10} height="h-72" />
      </div>
    </div>
  );
}
