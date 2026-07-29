"use client";

import type { Task, User } from "@/types";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Check,
  Clock,
  Hand,
  Loader2,
  UserCheck,
  Users2,
} from "lucide-react";
import { formatSmartDueDate, isOverdue } from "@/lib/due-date";
import { useSyncTask } from "@/lib/store";
import { useHydrated } from "@/lib/use-hydrated";

function userInitials(name: string) {
  return name.split(" ").map((w) => w[0]).slice(0, 2).join("");
}

export function TaskCard({ task }: { task: Task }) {
  const toggleWorking = useSyncTask((s) => s.toggleWorkingOnIt);
  const complete = useSyncTask((s) => s.completeTask);
  const claim = useSyncTask((s) => s.claimTask);
  const requestHelp = useSyncTask((s) => s.requestHelp);
  const teamMembers = useSyncTask((s) => s.teamMembers);
  const currentUser = useSyncTask((s) => s.currentUser);

  // `isOverdue` and `formatSmartDueDate` both call `new Date()` internally,
  // which differs between SSR and client (especially across timezones).
  // During SSR / first client render, treat nothing as overdue and show
  // the raw `due_date` string (already a stable YYYY-MM-DD from mock data).
  const hydrated = useHydrated();

  const overdue = hydrated ? isOverdue(task.due_date, task.status) : false;
  const dueLabel = hydrated ? formatSmartDueDate(task.due_date) : (task.due_date ?? "No due date");

  const completed = task.status === "completed";
  const isMine = task.assigned_to === currentUser.id;
  const isUnclaimed = task.assignment_mode === "open" && !task.assigned_to;

  const assignee: User | undefined =
    task.assignee ?? teamMembers.find((m) => m.user_id === task.assigned_to)?.user;
  const creator: User | undefined =
    task.creator ?? teamMembers.find((m) => m.user_id === task.created_by)?.user ?? currentUser;

  return (
    <Card
      className={cn(
        "p-3 transition-shadow",
        completed && "opacity-60",
        task.working_on_it && "ring-1 ring-primary/40"
      )}
    >
      <div className="flex items-start gap-3">
        <button
          onClick={() => !completed && complete(task.id)}
          disabled={completed}
          aria-label={completed ? "Completed" : "Mark complete"}
          // Browser-extension resilience — see Button.tsx for rationale.
          suppressHydrationWarning
          className={cn(
            "size-6 rounded-full border-2 grid place-items-center shrink-0 mt-0.5 transition-colors",
            completed
              ? "bg-primary border-primary text-primary-foreground"
              : "border-muted-foreground/40 hover:border-primary"
          )}
        >
          {completed && <Check className="size-3.5" />}
        </button>

        <div className="min-w-0 flex-1">
          <p className={cn("font-medium leading-snug", completed && "line-through")}>
            {task.title}
          </p>
          <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
            <Badge variant="outline" className={cn("gap-1", overdue && "border-destructive text-destructive")}>
              <Clock className="size-3" />
              {dueLabel}
              {overdue && " · overdue"}
            </Badge>

            {task.assignment_mode === "open" && isUnclaimed && (
              <Badge variant="secondary" className="gap-1">
                <Users2 className="size-3" />
                Open pool
              </Badge>
            )}
            {task.type === "personal" && (
              <Badge variant="secondary">Personal</Badge>
            )}
            {task.working_on_it && (
              <Badge className="gap-1">
                <Loader2 className="size-3 animate-spin" />
                Working on it
              </Badge>
            )}
          </div>

          {/* Attribution */}
          <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
            {assignee ? (
              <>
                <Avatar className="size-5">
                  <AvatarFallback className="text-[10px] bg-primary/15 text-primary">
                    {userInitials(assignee.display_name)}
                  </AvatarFallback>
                </Avatar>
                <span>Assigned to {assignee.display_name}</span>
              </>
            ) : (
              <>
                <Avatar className="size-5">
                  <AvatarFallback className="text-[10px] bg-muted">
                    {userInitials(creator.display_name)}
                  </AvatarFallback>
                </Avatar>
                <span>Created by {creator.display_name}</span>
              </>
            )}
          </div>

          {/* Actions */}
          {!completed && (
            <div className="flex flex-wrap gap-1.5 mt-3">
              {isUnclaimed && (
                <Button size="sm" onClick={() => claim(task.id)} className="h-8">
                  <UserCheck className="size-3.5 mr-1" />
                  Take this task
                </Button>
              )}
              {isMine && (
                <Button
                  size="sm"
                  variant={task.working_on_it ? "default" : "outline"}
                  onClick={() => toggleWorking(task.id)}
                  className="h-8"
                >
                  <Loader2 className={cn("size-3.5 mr-1", task.working_on_it && "animate-spin")} />
                  {task.working_on_it ? "Working on it" : "I'm working on it"}
                </Button>
              )}
              {(isMine || isUnclaimed) && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => requestHelp(task.id)}
                  className="h-8 text-muted-foreground"
                >
                  <Hand className="size-3.5 mr-1" />
                  Need help
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
