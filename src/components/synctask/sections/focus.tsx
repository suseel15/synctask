"use client";

import { useEffect, useRef, useState } from "react";
import { useSyncTask } from "@/lib/store";
import { SectionHeader } from "@/components/synctask/section-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Progress } from "@/components/ui/progress";
import { Play, Square, CheckCircle2, Timer } from "lucide-react";
import { formatMinutes } from "@/lib/due-date";
import { isToday } from "date-fns";
import { toast } from "sonner";
import { useHydrated } from "@/lib/use-hydrated";

const PRESETS = [25, 45, 60];

export function FocusSection() {
  const [duration, setDuration] = useState(25);
  const [custom, setCustom] = useState("");
  const [running, setRunning] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [tasksCompleted, setTasksCompleted] = useState(0);
  // Use ReturnType<typeof setInterval> so this compiles cleanly in both
  // Node (Timeout) and browser (number) type contexts.
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const completeRef = useRef<(success: boolean) => void>(() => {});

  const focusSessions = useSyncTask((s) => s.focusSessions);
  const recordFocusSession = useSyncTask((s) => s.recordFocusSession);

  // Hydration gate — `isToday()` uses local TZ and the mock data's
  // `started_at` is computed via `new Date(Date.now() - X)` at module init,
  // which fires separately on server and client. Defer to post-hydrate so
  // SSR HTML matches the first client render exactly.
  const hydrated = useHydrated();
  const todaySessions = hydrated
    ? focusSessions.filter((s) => s.started_at && isToday(new Date(s.started_at)))
    : [];
  const totalMins = todaySessions.reduce((sum, s) => sum + s.duration_minutes, 0);

  const complete = (success: boolean) => {
    setRunning(false);
    recordFocusSession({
      duration_minutes: duration,
      success,
      tasks_completed: tasksCompleted,
    });
    toast.success(success ? "Focus session complete!" : "Session ended");
  };

  // Keep the ref pointed at the latest `complete` closure so the interval
  // callback always sees the current `duration` and `tasksCompleted`.
  useEffect(() => {
    completeRef.current = complete;
  });

  useEffect(() => {
    if (!running) return;
    intervalRef.current = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          if (intervalRef.current) clearInterval(intervalRef.current);
          completeRef.current(true);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [running]);

  const start = () => {
    const d = custom ? parseInt(custom, 10) : duration;
    if (!d || d < 1) {
      toast.error("Pick a valid duration");
      return;
    }
    setDuration(d);
    setSecondsLeft(d * 60);
    setTasksCompleted(0);
    setRunning(true);
    toast.success(`Focus session started — ${d} min`);
  };

  const tickTask = () => setTasksCompleted((n) => n + 1);

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const pct = running ? ((duration * 60 - secondsLeft) / (duration * 60)) * 100 : 0;

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Focus Mode"
        subtitle={`${formatMinutes(totalMins)} focused today · ${todaySessions.length} session(s)`}
      />

      {!running ? (
        <Card className="p-5">
          <div className="text-center mb-4">
            <div className="size-16 rounded-full bg-primary/10 grid place-items-center mx-auto mb-2">
              <Timer className="size-8 text-primary" />
            </div>
            <p className="text-sm text-muted-foreground">Pick a duration and start a distraction-free session.</p>
          </div>

          <div className="space-y-3">
            <ToggleGroup
              type="single"
              value={String(duration)}
              onValueChange={(v) => v && setDuration(parseInt(v, 10))}
              className="justify-center"
            >
              {PRESETS.map((p) => (
                <ToggleGroupItem key={p} value={String(p)} aria-label={`${p} minutes`}>
                  {p} min
                </ToggleGroupItem>
              ))}
            </ToggleGroup>

            <div className="flex items-center gap-2 max-w-[180px] mx-auto">
              <input
                type="number"
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
                placeholder="Custom (min)"
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                min={1}
                max={180}
              />
            </div>

            <Button className="w-full" size="lg" onClick={start}>
              <Play className="size-4 mr-2" />
              Start focus session
            </Button>
          </div>
        </Card>
      ) : (
        <Card className="p-6">
          <div className="text-center">
            <div className="text-6xl font-bold tabular-nums tracking-tighter mb-2">
              {String(mins).padStart(2, "0")}:{String(secs).padStart(2, "0")}
            </div>
            <p className="text-sm text-muted-foreground mb-4">{duration}-minute focus session in progress</p>
            <Progress value={pct} className="h-2 mb-6" />

            <div className="flex items-center justify-center gap-6 mb-6">
              <div className="text-center">
                <div className="text-2xl font-semibold">{tasksCompleted}</div>
                <div className="text-xs text-muted-foreground">Tasks done</div>
              </div>
              <div className="size-px h-10 bg-border" />
              <div className="text-center">
                <div className="text-2xl font-semibold">{duration}</div>
                <div className="text-xs text-muted-foreground">Minutes</div>
              </div>
            </div>

            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={tickTask}>
                <CheckCircle2 className="size-4 mr-2" />
                Complete a task
              </Button>
              <Button variant="destructive" className="flex-1" onClick={() => complete(false)}>
                <Square className="size-4 mr-2" />
                End early
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Past sessions */}
      <div>
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-2">
          Recent sessions
        </h2>
        <div className="space-y-2">
          {focusSessions.slice(0, 5).map((s) => (
            <Card key={s.id} className="p-3 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className={`size-9 rounded-full grid place-items-center ${s.success ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"}`}>
                  <Timer className="size-4" />
                </div>
                <div>
                  <div className="text-sm font-medium">{formatMinutes(s.duration_minutes)} session</div>
                  <div className="text-xs text-muted-foreground">
                    {s.tasks_completed} task{s.tasks_completed !== 1 ? "s" : ""} completed · {new Date(s.started_at).toLocaleDateString()}
                  </div>
                </div>
              </div>
              <Badge variant={s.success ? "default" : "outline"}>
                {s.success ? "Success" : "Ended"}
              </Badge>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
