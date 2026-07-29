"use client";

import { useSyncTask } from "@/lib/store";
import { Card } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { formatTimeAgo } from "@/lib/due-date";
import {
  CheckCircle2,
  CircleDot,
  Hand,
  LogIn,
  LogOut,
  Plus,
  UserCheck,
  Loader2,
  ShieldCheck,
  ShieldOff,
  Timer,
  MessageSquare,
} from "lucide-react";
import type { ActionType } from "@/types";
import { useHydrated } from "@/lib/use-hydrated";

const ICONS: Record<ActionType, React.ComponentType<{ className?: string }>> = {
  task_created: Plus,
  task_assigned: UserCheck,
  task_claimed: UserCheck,
  task_completed: CheckCircle2,
  login: LogIn,
  logout: LogOut,
  help_requested: Hand,
  comment_added: MessageSquare,
  focus_started: Timer,
  focus_completed: CheckCircle2,
  working_on_it: Loader2,
  consent_granted: ShieldCheck,
  consent_revoked: ShieldOff,
};

const LABELS: Record<ActionType, string> = {
  task_created: "created task",
  task_assigned: "assigned task",
  task_claimed: "claimed task",
  task_completed: "completed task",
  login: "logged in",
  logout: "logged out",
  help_requested: "requested help on",
  comment_added: "commented on",
  focus_started: "started a focus session",
  focus_completed: "completed a focus session",
  working_on_it: "started working on",
  consent_granted: "granted monitoring consent",
  consent_revoked: "revoked monitoring consent",
};

function initials(name: string) {
  return name.split(" ").map((w) => w[0]).slice(0, 2).join("");
}

export function ActivityTimeline({ limit, height = "h-72" }: { limit?: number; height?: string }) {
  const activities = useSyncTask((s) => s.activities);
  const teamMembers = useSyncTask((s) => s.teamMembers);
  const currentUser = useSyncTask((s) => s.currentUser);
  // `formatTimeAgo` uses `Date.now()` at render time, which differs between
  // SSR and client. Render empty string until hydrated so SSR output matches.
  const hydrated = useHydrated();

  const rows = (limit ? activities.slice(0, limit) : activities).map((a) => {
    const user = a.user ?? teamMembers.find((m) => m.user_id === a.user_id)?.user ?? currentUser;
    return { ...a, _user: user };
  });

  return (
    <Card className="p-0 overflow-hidden">
      <ScrollArea className={height}>
        <ol className="divide-y divide-border">
          {rows.length === 0 && (
            <li className="p-6 text-sm text-muted-foreground text-center">
              No activity yet.
            </li>
          )}
          {rows.map((a) => {
            const Icon = ICONS[a.action_type] ?? CircleDot;
            return (
              <li key={a.id} className="flex items-start gap-3 p-3">
                <Avatar className="size-8 mt-0.5">
                  <AvatarFallback className="text-[10px] bg-primary/15 text-primary">
                    {initials(a._user.display_name)}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <p className="text-sm leading-snug">
                    <span className="font-medium">{a._user.display_name}</span>{" "}
                    <span className="text-muted-foreground">{LABELS[a.action_type]}</span>
                    {a.task && (
                      <>
                        {" "}
                        <span className="font-medium">&quot;{a.task.title}&quot;</span>
                      </>
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {hydrated ? formatTimeAgo(a.created_at) : ""}
                  </p>
                </div>
                <Icon className="size-4 text-muted-foreground mt-1.5 shrink-0" />
              </li>
            );
          })}
        </ol>
      </ScrollArea>
    </Card>
  );
}
