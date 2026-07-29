"use client";

import { useState } from "react";
import { useSyncTask } from "@/lib/store";
import { SectionHeader } from "@/components/synctask/section-header";
import { TaskCard } from "@/components/synctask/task-card";
import { CreateTaskSheet } from "@/components/synctask/create-task-sheet";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Card } from "@/components/ui/card";
import { isToday, parseISO, isPast } from "date-fns";
import { useHydrated } from "@/lib/use-hydrated";

type Filter = "all" | "today" | "pending" | "open_pool" | "overdue" | "completed";

export function TasksSection() {
  const tasks = useSyncTask((s) => s.tasks);
  const currentUser = useSyncTask((s) => s.currentUser);
  const [filter, setFilter] = useState<Filter>("today");

  const myTasks = tasks.filter((t) => t.assigned_to === currentUser.id || t.created_by === currentUser.id);
  const openPool = tasks.filter((t) => t.assignment_mode === "open" && !t.assigned_to);

  // Hydration gate — `isToday()`/`isPast()` depend on local TZ, so defer
  // any filter that uses them to post-hydrate. Filters that don't depend
  // on time (pending / completed / open_pool / all) are safe to run during
  // SSR and produce identical output on server and client.
  const hydrated = useHydrated();

  const filtered = (() => {
    switch (filter) {
      case "today":     return hydrated ? myTasks.filter((t) => t.due_date && isToday(parseISO(t.due_date)) && t.status !== "completed") : [];
      case "pending":   return myTasks.filter((t) => t.status === "pending" || t.status === "in_progress");
      case "overdue":   return hydrated ? myTasks.filter((t) => t.status === "overdue" || (t.due_date && isPast(parseISO(t.due_date)) && t.status !== "completed")) : [];
      case "completed": return myTasks.filter((t) => t.status === "completed");
      case "open_pool": return openPool;
      default:          return myTasks;
    }
  })();

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Tasks"
        subtitle="Created by you, assigned to you, or open for the taking."
        action={<CreateTaskSheet />}
      />

      <Tabs value={filter} onValueChange={(v) => setFilter(v as Filter)}>
        <TabsList className="w-full justify-start overflow-x-auto no-scrollbar">
          <TabsTrigger value="today">Today</TabsTrigger>
          <TabsTrigger value="pending">Pending</TabsTrigger>
          <TabsTrigger value="open_pool">Open pool</TabsTrigger>
          <TabsTrigger value="overdue">Overdue</TabsTrigger>
          <TabsTrigger value="completed">Completed</TabsTrigger>
          <TabsTrigger value="all">All</TabsTrigger>
        </TabsList>

        <TabsContent value={filter} className="mt-4">
          {filtered.length === 0 ? (
            <Card className="p-8 text-center text-sm text-muted-foreground">
              {filter === "open_pool"
                ? "No unclaimed tasks. Create one with “Open pool” assignment to populate this list."
                : "No tasks match this filter."}
            </Card>
          ) : (
            <div className="space-y-2">
              {filtered.map((t) => (
                <TaskCard key={t.id} task={t} />
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
