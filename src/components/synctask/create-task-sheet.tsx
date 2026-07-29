"use client";

import { useState } from "react";
import { useSyncTask } from "@/lib/store";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  SheetFooter,
  SheetClose,
} from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Calendar } from "@/components/ui/calendar";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Plus, Calendar as CalIcon } from "lucide-react";
import { format, parseISO } from "date-fns";
import { formatSmartDueDate } from "@/lib/due-date";
import type { TaskType, AssignmentMode } from "@/types";
import { toast } from "sonner";

export function CreateTaskSheet() {
  const createTask = useSyncTask((s) => s.createTask);
  const teamMembers = useSyncTask((s) => s.teamMembers);
  const mode = useSyncTask((s) => s.mode);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState<Date | undefined>(new Date());
  const [type, setType] = useState<TaskType>("shared");
  const [assignmentMode, setAssignmentMode] = useState<AssignmentMode>("assigned");
  const [assignedTo, setAssignedTo] = useState<string>("");

  const reset = () => {
    setTitle("");
    setDueDate(new Date());
    setType("shared");
    setAssignmentMode("assigned");
    setAssignedTo("");
  };

  const submit = () => {
    if (!title.trim()) {
      toast.error("Task name is required");
      return;
    }
    createTask({
      title: title.trim(),
      due_date: dueDate ? format(dueDate, "yyyy-MM-dd") : null,
      type,
      assignment_mode: assignmentMode,
      assigned_to: assignmentMode === "assigned" ? (assignedTo || null) : null,
    });
    toast.success("Task created");
    reset();
    setOpen(false);
  };

  const memberOptions = teamMembers.filter((m) => m.role === "member");

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button size="sm" className="gap-1">
          <Plus className="size-4" />
          New task
        </Button>
      </SheetTrigger>
      <SheetContent className="w-full sm:max-w-md flex flex-col">
        <SheetHeader>
          <SheetTitle>New task</SheetTitle>
          <SheetDescription>
            Should take under 10 seconds. No description or priority needed.
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {/* Task name */}
          <div className="space-y-1.5">
            <Label htmlFor="task-title">Task name</Label>
            <Input
              id="task-title"
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Finalize launch deck"
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit();
              }}
            />
          </div>

          {/* Due date */}
          <div className="space-y-1.5">
            <Label>Due date</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className="w-full justify-start gap-2 font-normal">
                  <CalIcon className="size-4" />
                  {dueDate ? formatSmartDueDate(format(dueDate, "yyyy-MM-dd")) : "No due date"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={dueDate}
                  onSelect={setDueDate}
                  initialFocus
                />
                <div className="flex gap-2 p-2 border-t">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="flex-1"
                    onClick={() => setDueDate(new Date())}
                  >
                    Today
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="flex-1"
                    onClick={() => {
                      const d = new Date(); d.setDate(d.getDate() + 1);
                      setDueDate(d);
                    }}
                  >
                    Tomorrow
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="flex-1"
                    onClick={() => setDueDate(undefined)}
                  >
                    Clear
                  </Button>
                </div>
              </PopoverContent>
            </Popover>
            {dueDate && (
              <p className="text-xs text-muted-foreground">
                Will display as &quot;{formatSmartDueDate(format(dueDate, "yyyy-MM-dd"))}&quot;
              </p>
            )}
          </div>

          {/* Type: personal / shared (Duo) */}
          {mode !== "solo" && (
            <div className="space-y-1.5">
              <Label>Type</Label>
              <ToggleGroup
                type="single"
                value={type}
                onValueChange={(v) => v && setType(v as TaskType)}
                className="justify-start"
              >
                <ToggleGroupItem value="personal" aria-label="Personal">Personal</ToggleGroupItem>
                <ToggleGroupItem value="shared" aria-label="Shared">Shared</ToggleGroupItem>
              </ToggleGroup>
            </div>
          )}

          {/* Assignment mode (Team) */}
          {mode === "team" && (
            <div className="space-y-1.5">
              <Label>Assignment</Label>
              <ToggleGroup
                type="single"
                value={assignmentMode}
                onValueChange={(v) => v && setAssignmentMode(v as AssignmentMode)}
                className="justify-start"
              >
                <ToggleGroupItem value="assigned" aria-label="Assigned">Assigned</ToggleGroupItem>
                <ToggleGroupItem value="open" aria-label="Open pool">Open pool</ToggleGroupItem>
              </ToggleGroup>
              {assignmentMode === "assigned" && (
                <Select value={assignedTo} onValueChange={setAssignedTo}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Assign to (leave empty for yourself)" />
                  </SelectTrigger>
                  <SelectContent>
                    {memberOptions.map((m) => (
                      <SelectItem key={m.user_id} value={m.user_id}>
                        {m.user?.display_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              {assignmentMode === "open" && (
                <p className="text-xs text-muted-foreground">
                  Goes into the shared Available Tasks pool — any member can claim it.
                </p>
              )}
            </div>
          )}
        </div>

        <SheetFooter>
          <SheetClose asChild>
            <Button variant="ghost">Cancel</Button>
          </SheetClose>
          <Button onClick={submit}>Create task</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
