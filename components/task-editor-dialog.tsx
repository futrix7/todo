"use client";

import * as React from "react";
import { CalendarClock, CheckSquare, Flame, Plus } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { CATEGORIES, DURATIONS, REPEATS } from "@/lib/task-options";
import { dateKey, minutesBetweenTimes } from "@/lib/date-utils";
import type { Priority, Repeat, Task, TaskGroup } from "@/lib/types";

export interface WorkFormValues {
  title: string;
  notes?: string;
  groupId: string;
  priority: Priority;
  category: string;
  dueDate: string;
  startTime: string;
  endTime: string;
  duration: number;
  repeat: Repeat;
  reminder: boolean;
  streakEnabled: boolean;
  addToCalendar: boolean;
}

export type TaskFormValues = WorkFormValues;

const EMPTY_FORM: WorkFormValues = {
  title: "",
  notes: "",
  groupId: "",
  priority: "medium",
  category: "",
  dueDate: "",
  startTime: "",
  endTime: "",
  duration: 30,
  repeat: "none",
  reminder: false,
  streakEnabled: false,
  addToCalendar: false,
};

function formFromTask(work: Task): WorkFormValues {
  return {
    title: work.title,
    notes: work.notes ?? "",
    groupId: work.groupId ?? "",
    priority: work.priority,
    category: work.category,
    dueDate: work.dueDate ?? "",
    startTime: work.startTime ?? "",
    endTime: work.endTime ?? "",
    duration: work.duration ?? 30,
    repeat: work.repeat,
    reminder: work.reminder,
    streakEnabled: work.streakEnabled,
    addToCalendar: work.addToCalendar ?? false,
  };
}

export function taskFromForm(
  form: WorkFormValues,
  existing?: Task
): Task {
  const scheduledMinutes = minutesBetweenTimes(form.startTime, form.endTime);
  return {
    id: existing?.id ?? `t${Date.now().toString(36)}`,
    title: form.title.trim(),
    notes: (form.notes ?? "").trim() || undefined,
    groupId: form.groupId || undefined,
    completed: existing?.completed ?? false,
    priority: form.priority,
    category: form.category,
    dueDate: form.dueDate || undefined,
    startTime: form.startTime || undefined,
    endTime: form.endTime || undefined,
    duration: scheduledMinutes ?? form.duration,
    repeat: form.repeat,
    reminder: form.reminder,
    streakEnabled: form.streakEnabled,
    addToCalendar: form.addToCalendar,
    currentStreak: existing?.currentStreak ?? 0,
    longestStreak: existing?.longestStreak ?? 0,
    lastCompletedOn: existing?.lastCompletedOn,
    createdAt: existing?.createdAt ?? dateKey(new Date()),
  };
}

function TaskForm({
  task,
  groups,
  defaultGroupId,
  defaultDueDate,
  defaultStartTime,
  defaultEndTime,
  defaultAddToCalendar,
  autoFocusTitle,
  onSave,
  onCancel,
}: {
  task?: Task | null;
  groups: TaskGroup[];
  defaultGroupId?: string;
  defaultDueDate?: string;
  defaultStartTime?: string;
  defaultEndTime?: string;
  defaultAddToCalendar?: boolean;
  autoFocusTitle?: boolean;
  onSave: (form: WorkFormValues) => void;
  onCancel: () => void;
}) {
  const isEditing = Boolean(task);
  const titleInputRef = React.useRef<HTMLInputElement>(null);
  const [tab, setTab] = React.useState<"simple" | "advanced">("simple");
  const [form, setForm] = React.useState<WorkFormValues>(() =>
    task
      ? formFromTask(task)
      : {
          ...EMPTY_FORM,
          groupId: defaultGroupId ?? "",
          dueDate: defaultDueDate ?? "",
          startTime: defaultStartTime ?? "",
          endTime: defaultEndTime ?? "",
          addToCalendar: defaultAddToCalendar ?? false,
        }
  );
  const scheduledMinutes = minutesBetweenTimes(form.startTime, form.endTime);

  React.useEffect(() => {
    if (!autoFocusTitle) return;
    const frame = window.requestAnimationFrame(() => {
      titleInputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [autoFocusTitle]);

  const set = <K extends keyof WorkFormValues>(
    key: K,
    value: WorkFormValues[K]
  ) => setForm((previous) => ({ ...previous, [key]: value }));

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!form.title.trim()) {
      toast.error("Give your task a title first.");
      return;
    }
    onSave(form);
  }

  function advanceOnEnter(event: React.KeyboardEvent<HTMLFormElement>) {
    if (
      event.key !== "Enter" ||
      event.shiftKey ||
      event.nativeEvent.isComposing ||
      !(event.target instanceof HTMLInputElement) &&
        !(event.target instanceof HTMLTextAreaElement)
    ) {
      return;
    }

    const isTitleField =
      event.target instanceof HTMLInputElement && event.target.id === "task-title";

    const fields = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>(
        'input:not([type="hidden"]):not(:disabled),textarea:not(:disabled),[data-slot="select-trigger"]:not([aria-disabled="true"]),[data-slot="switch"]:not([data-disabled="true"])'
      )
    ).filter((field) => field.getClientRects().length > 0);
    const currentIndex = fields.indexOf(event.target);
    if (currentIndex === -1) return;

    event.preventDefault();

    // If on title field, move focus to the add task button
    if (isTitleField) {
      const firstButton = event.currentTarget.querySelector<
        HTMLButtonElement >('button[type="submit"]');
      if (firstButton) {
        firstButton.focus();
        return;
      }
    }

    const nextField = fields[currentIndex + 1];
    if (nextField) {
      nextField.focus();
    } else {
      event.currentTarget.requestSubmit();
    }
  }

  return (
    <form
      onSubmit={submit}
      onKeyDown={advanceOnEnter}
      autoComplete="off"
      className="flex min-h-0 flex-1 flex-col"
    >
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 py-5">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="task-title">Title</Label>
          <Input
            id="task-title"
            ref={titleInputRef}
            value={form.title}
            onChange={(event) => set("title", event.target.value)}
            autoComplete="off"
          />
        </div>
        <Tabs value={tab} onValueChange={(value) => setTab(value as "simple" | "advanced")}>
          <TabsList variant="line" className="w-full">
            <TabsTrigger value="simple" className="flex-1">
              <CheckSquare /> Simple
            </TabsTrigger>
            <TabsTrigger value="advanced" className="flex-1">
              <CalendarClock /> Advanced
            </TabsTrigger>
          </TabsList>

          <TabsContent value="simple" className="flex flex-col gap-3 pt-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="task-notes">Notes</Label>
              <Textarea
                id="task-notes"
                rows={3}
                value={form.notes}
                onChange={(event) => set("notes", event.target.value)}
                autoComplete="off"
              />
            </div>
          </TabsContent>

          <TabsContent value="advanced" className="flex flex-col gap-3 pt-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="task-date">Due date</Label>
                <Input
                  id="task-date"
                  type="date"
                  value={form.dueDate}
                  onChange={(event) => set("dueDate", event.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="task-time">Start time</Label>
                <Input
                  id="task-time"
                  type="time"
                  value={form.startTime}
                  onChange={(event) => set("startTime", event.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="task-end-time">End time</Label>
                <Input
                  id="task-end-time"
                  type="time"
                  value={form.endTime}
                  onChange={(event) => set("endTime", event.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Duration</Label>
                {scheduledMinutes ? (
                  <Input
                    readOnly
                    value={`${scheduledMinutes} min`}
                    aria-label="Duration from start and end time"
                    className="bg-muted/40"
                  />
                ) : (
                  <Select
                    value={form.duration}
                    onValueChange={(value) => set("duration", Number(value))}
                    items={DURATIONS.map((duration) => ({
                      value: duration,
                      label: `${duration} min`,
                    }))}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {DURATIONS.map((duration) => (
                        <SelectItem key={duration} value={duration}>
                          {duration} min
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label>Repeat</Label>
                <Select
                  value={form.repeat}
                  onValueChange={(value) => set("repeat", value as Repeat)}
                  items={REPEATS.map((repeat) => ({
                    value: repeat.value,
                    label: repeat.label,
                  }))}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {REPEATS.map((repeat) => (
                      <SelectItem key={repeat.value} value={repeat.value}>
                        {repeat.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Task group</Label>
                <Select
                  value={form.groupId || "none"}
                  onValueChange={(value) =>
                    set("groupId", value === null || value === "none" ? "" : value)
                }
                items={[
                  { value: "none", label: "No group" },
                  ...groups.map((group) => ({
                    value: group.id,
                    label: group.name,
                  })),
                ]}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No group</SelectItem>
                    {groups.map((group) => (
                      <SelectItem key={group.id} value={group.id}>
                        {group.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Priority</Label>
                <Select
                  value={form.priority}
                  onValueChange={(value) => set("priority", value as Priority)}
                  items={[
                    { value: "low", label: "Low" },
                    { value: "medium", label: "Medium" },
                    { value: "high", label: "High" },
                  ]}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="low">Low</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Category</Label>
                <Select
                  value={form.category || "none"}
                  onValueChange={(value) =>
                    set("category", value === null || value === "none" ? "" : value)
                  }
                  items={[
                    { value: "none", label: "No category" },
                    ...CATEGORIES.map((category) => ({
                      value: category,
                      label: category,
                    })),
                  ]}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No category</SelectItem>
                    {CATEGORIES.map((category) => (
                      <SelectItem key={category} value={category}>
                        {category}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="task-notes-adv">Notes</Label>
              <Textarea
                id="task-notes-adv"
                rows={2}
                value={form.notes}
                onChange={(event) => set("notes", event.target.value)}
                autoComplete="off"
              />
            </div>

            <div className="flex flex-col gap-2.5 rounded-lg border bg-muted/40 p-3">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-medium">Reminder</p>
                <Switch
                  checked={form.reminder}
                  onCheckedChange={(value) => set("reminder", value)}
                />
              </div>
              <div className="h-px bg-border" />
              <div className="flex items-center justify-between gap-3">
                <p className="flex items-center gap-1.5 text-sm font-medium">
                  <Flame className="size-3.5 text-primary" /> Track streak
                </p>
                <Switch
                  checked={form.streakEnabled}
                  onCheckedChange={(value) => set("streakEnabled", value)}
                />
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </div>

      <DrawerFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit">
          <Plus /> {isEditing ? "Save changes" : "Add task"}
        </Button>
      </DrawerFooter>
    </form>
  );
}

export function TaskEditorDialog({
  open,
  onOpenChange,
  task,
  groups,
  defaultGroupId,
  defaultDueDate,
  defaultStartTime,
  defaultEndTime,
  defaultAddToCalendar,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task?: Task | null;
  groups: TaskGroup[];
  defaultGroupId?: string;
  defaultDueDate?: string;
  defaultStartTime?: string;
  defaultEndTime?: string;
  defaultAddToCalendar?: boolean;
  onSave: (form: WorkFormValues) => void;
}) {
  const [closingTask, setClosingTask] = React.useState(task);
  const [formResetKey, setFormResetKey] = React.useState(0);
  const displayedTask = open ? task : closingTask;
  const isMobile = useIsMobile();

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) setClosingTask(task);
    onOpenChange(nextOpen);
  };

  const handleOpenChangeComplete = (nextOpen: boolean) => {
    if (!nextOpen) {
      setClosingTask(null);
      setFormResetKey((current) => current + 1);
    }
  };

  const editorForm = (
    <TaskForm
      key={
        `${displayedTask?.id ?? "new"}-${defaultGroupId ?? "none"}-${defaultDueDate ?? "undated"}-${defaultStartTime ?? "untimed"}-${defaultEndTime ?? "no-end"}-${defaultAddToCalendar ?? false}-${formResetKey}`
      }
      task={displayedTask}
      groups={groups}
      defaultGroupId={defaultGroupId}
      defaultDueDate={defaultDueDate}
      defaultStartTime={defaultStartTime}
      defaultEndTime={defaultEndTime}
      defaultAddToCalendar={defaultAddToCalendar}
      autoFocusTitle={!isMobile}
      onSave={(values) => {
        setClosingTask(displayedTask);
        onSave(values);
      }}
      onCancel={() => onOpenChange(false)}
    />
  );

  if (isMobile) {
    return (
      <Drawer
        open={open}
        onOpenChange={handleOpenChange}
        onOpenChangeComplete={handleOpenChangeComplete}
        swipeDirection="down"
      >
        <DrawerContent className="max-h-[calc(100dvh-0.5rem)]">
          <DrawerHeader>
            <DrawerTitle>
              {displayedTask ? "Edit task" : "New task"}
            </DrawerTitle>
            <DrawerDescription>
              {displayedTask
                ? "Update the details for this task."
                : "Add a task to your daily plan."}
            </DrawerDescription>
          </DrawerHeader>
          {editorForm}
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      onOpenChangeComplete={handleOpenChangeComplete}
    >
      <DialogContent className="max-w-xl gap-0 p-0 sm:max-w-xl">
        <DialogHeader className="px-5 pt-5 pb-4">
          <DialogTitle>
            {displayedTask ? "Edit task" : "New task"}
          </DialogTitle>
          <DialogDescription>
            {displayedTask
              ? "Update the details for this task."
              : "Add a task to your daily plan."}
          </DialogDescription>
        </DialogHeader>
        {editorForm}
      </DialogContent>
    </Dialog>
  );
}