"use client";

import { useState } from "react";
import { useSyncTask } from "@/lib/store";
import { SectionHeader } from "@/components/synctask/section-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { TaskCard } from "@/components/synctask/task-card";
import { Calendar } from "@/components/ui/calendar";
import { format, parseISO, isSameDay } from "date-fns";
import { CheckCircle2, CircleDot } from "lucide-react";

export function CalendarSection() {
  const tasks = useSyncTask((s) => s.tasks);
  const [selected, setSelected] = useState<Date>(new Date());

  const tasksByDate = new Map<string, typeof tasks>();
  for (const t of tasks) {
    if (!t.due_date) continue;
    const arr = tasksByDate.get(t.due_date) ?? [];
    arr.push(t);
    tasksByDate.set(t.due_date, arr);
  }

  const selectedKey = format(selected, "yyyy-MM-dd");
  const selectedTasks = tasksByDate.get(selectedKey) ?? [];

  // Build modifiers for the calendar
  const hasTask = (date: Date) => tasksByDate.has(format(date, "yyyy-MM-dd"));
  const allCompleted = (date: Date) => {
    const arr = tasksByDate.get(format(date, "yyyy-MM-dd"));
    return arr && arr.length > 0 && arr.every((t) => t.status === "completed");
  };

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Calendar"
        subtitle={format(selected, "EEEE, d MMM yyyy")}
      />

      <Card className="p-3">
        <Calendar
          mode="single"
          selected={selected}
          onSelect={(d) => d && setSelected(d)}
          modifiers={{
            hasTask: (d) => hasTask(d),
            allDone: (d) => allCompleted(d),
          }}
          modifiersClassNames={{
            hasTask: "relative after:absolute after:bottom-1 after:left-1/2 after:-translate-x-1/2 after:size-1 after:rounded-full after:bg-primary",
            allDone: "relative after:absolute after:bottom-1 after:left-1/2 after:-translate-x-1/2 after:size-1 after:rounded-full after:bg-muted-foreground/50",
          }}
          className="p-0"
        />
        <div className="flex items-center gap-4 px-2 py-3 text-xs text-muted-foreground border-t mt-2">
          <span className="flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-primary" /> Has tasks
          </span>
          <span className="flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-muted-foreground/50" /> All completed
          </span>
        </div>
      </Card>

      <div>
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-2">
          {selectedTasks.length === 0 ? "No tasks" : `${selectedTasks.length} task${selectedTasks.length > 1 ? "s" : ""}`}
          {" "}for {format(selected, "d MMM")}
        </h2>
        {selectedTasks.length === 0 ? (
          <Card className="p-8 text-center text-sm text-muted-foreground">
            Nothing scheduled. Enjoy the breather.
          </Card>
        ) : (
          <div className="space-y-2">
            {selectedTasks.map((t) => (
              <TaskCard key={t.id} task={t} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
