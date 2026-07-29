"use client";

import { useState } from "react";
import { useSyncTask } from "@/lib/store";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Sparkles, Send, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatSmartDueDate } from "@/lib/due-date";
import { isOverdue } from "@/lib/due-date";
import { CURRENT_USER_ID } from "@/lib/mock-data";

interface Msg {
  role: "user" | "assistant";
  content: string;
}

const SUGGESTIONS = [
  "What tasks are due today?",
  "What's still unclaimed in the pool?",
  "Summarize today's progress",
  "Which overdue tasks need attention?",
];

/**
 * Builds a grounded context payload from the live store — this is what the
 * server uses to ground Gemini. Only the current user's accessible data
 * (own tasks, own usage, plus — for admins — team tasks) is included.
 */
function buildContext() {
  const s = useSyncTask.getState();
  const myTasks = s.tasks.filter((t) => t.assigned_to === CURRENT_USER_ID || t.created_by === CURRENT_USER_ID);
  const teamTasks = s.tasks;
  return {
    user: { id: s.currentUser.id, name: s.currentUser.display_name, role: s.teamMembers.find((m) => m.user_id === s.currentUser.id)?.role ?? "member" },
    mode: s.mode,
    team: s.team ? { id: s.team.id, name: s.team.name, watchlist: s.team.watchlist_apps } : null,
    tasks: {
      mine: myTasks.map((t) => ({
        title: t.title, status: t.status, due: formatSmartDueDate(t.due_date),
        overdue: isOverdue(t.due_date, t.status), working_on_it: t.working_on_it,
        assignment: t.assignment_mode,
      })),
      open_pool: teamTasks.filter((t) => t.assignment_mode === "open" && !t.assigned_to).map((t) => ({
        title: t.title, due: formatSmartDueDate(t.due_date),
      })),
      team_total: teamTasks.length,
      team_completed: teamTasks.filter((t) => t.status === "completed").length,
    },
    usage: s.usageSnapshot ? {
      screen_time_minutes: s.usageSnapshot.screen_time_minutes,
      unlock_count: s.usageSnapshot.unlock_count,
      top_apps: s.appUsage.slice(0, 5).map((a) => ({ app: a.app_name, minutes: a.time_used_today_minutes, launches: a.launch_count })),
    } : null,
    focus_today: s.focusSessions
      .filter((f) => f.started_at && new Date(f.started_at).toDateString() === new Date().toDateString())
      .reduce((sum, f) => sum + f.duration_minutes, 0),
    productivity_score: s.productivityScore?.score ?? null,
  };
}

export function AIAssistantPanel({ compact = false }: { compact?: boolean }) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  const ask = async (q: string) => {
    if (!q.trim() || loading) return;
    const userMsg: Msg = { role: "user", content: q };
    setMessages((m) => [...m, userMsg]);
    setInput("");
    setLoading(true);
    try {
      const res = await fetch("/api/ai?XTransformPort=3000", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q, context: buildContext() }),
      });
      const data = await res.json();
      setMessages((m) => [...m, { role: "assistant", content: data.answer || "Sorry, I couldn't generate a response. Please try again." }]);
    } catch {
      setMessages((m) => [...m, { role: "assistant", content: "Network error. Please retry." }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="p-0 overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-3 border-b border-border">
        <div className="size-7 rounded-md bg-primary/15 text-primary grid place-items-center">
          <Sparkles className="size-4" />
        </div>
        <div className="flex-1">
          <div className="text-sm font-semibold">AI Assistant</div>
          <div className="text-xs text-muted-foreground">Grounded in your tasks &amp; usage data</div>
        </div>
      </div>

      {messages.length === 0 ? (
        <div className="p-3 space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {SUGGESTIONS.map((s) => (
              <Button
                key={s}
                variant="secondary"
                size="sm"
                className="text-xs h-7"
                onClick={() => ask(s)}
              >
                {s}
              </Button>
            ))}
          </div>
          {compact && (
            <p className="text-xs text-muted-foreground px-1 pt-1">
              Ask anything about your tasks, your team&apos;s progress, or your usage patterns.
            </p>
          )}
        </div>
      ) : (
        <ScrollArea className={compact ? "h-64" : "h-80"}>
          <div className="p-3 space-y-3">
            {messages.map((m, i) => (
              <div
                key={i}
                className={cn(
                  "flex",
                  m.role === "user" ? "justify-end" : "justify-start"
                )}
              >
                <div
                  className={cn(
                    "max-w-[85%] rounded-lg px-3 py-2 text-sm",
                    m.role === "user"
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted"
                  )}
                >
                  {m.content}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex justify-start">
                <div className="bg-muted rounded-lg px-3 py-2 text-sm flex items-center gap-2">
                  <Loader2 className="size-3 animate-spin" /> Thinking…
                </div>
              </div>
            )}
          </div>
        </ScrollArea>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(input);
        }}
        className="flex items-center gap-2 p-3 border-t border-border"
      >
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask SyncTask AI…"
          className="h-9"
        />
        <Button type="submit" size="icon" disabled={loading || !input.trim()} className="size-9">
          <Send className="size-4" />
        </Button>
      </form>
    </Card>
  );
}
