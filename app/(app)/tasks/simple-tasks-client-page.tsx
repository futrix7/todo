"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ArrowRight,
  ListChecks,
  Loader2,
  MoreVertical,
  Pencil,
  Plus,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import { useAuth } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import {
  loadSimpleTasks,
  removeSimpleTask,
  saveSimpleTask,
} from "@/lib/supabase/simple-task-data";
import type { Priority, Repeat, SimpleTask } from "@/lib/types";
import { useSupabaseDataStatus } from "@/components/supabase-data-provider";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { TaskCheckbox } from "@/components/task-checkbox";
import { ResponsiveOverlay } from "@/components/responsive-overlay";
import { CATEGORIES, REPEATS } from "@/lib/task-options";
import { useCalendarStore } from "@/lib/store";

const EMPTY_TASKS: SimpleTask[] = [];

type Filter = "all" | "active" | "done";

type TaskDetailsDraft = {
  priority: Priority;
  notes: string;
  category: string;
  dueDate: string;
  startTime: string;
  endTime: string;
  duration: string;
  repeat: Repeat;
  reminder: boolean;
  streakEnabled: boolean;
  addToCalendar: boolean;
};

const EMPTY_TASK_DETAILS: TaskDetailsDraft = {
  priority: "medium",
  notes: "",
  category: "",
  dueDate: "",
  startTime: "",
  endTime: "",
  duration: "",
  repeat: "none",
  reminder: false,
  streakEnabled: false,
  addToCalendar: false,
};

const SELECT_CLASS =
  "h-11 min-w-0 rounded-xl border border-input bg-background px-3 text-base font-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

/* ───────────── helpers ───────────── */

type Meta = { label: string; tone?: "danger" };

function sortTasks(list: SimpleTask[]) {
  return [...list].sort(
    (a, b) =>
      Number(a.completed) - Number(b.completed) ||
      b.createdAt.localeCompare(a.createdAt)
  );
}

function parseLocalDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

function formatDue(iso: string, completed: boolean): Meta {
  const due = parseLocalDate(iso);
  if (!due) return { label: `Due ${iso}` };

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = Math.round((due.getTime() - today.getTime()) / 86_400_000);

  const short = due.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    ...(due.getFullYear() !== today.getFullYear() && { year: "numeric" }),
  });

  if (diff === 0) return { label: "Due today" };
  if (diff === 1) return { label: "Due tomorrow" };
  if (diff === -1) {
    return { label: "Due yesterday", tone: completed ? undefined : "danger" };
  }
  if (diff < 0) {
    return { label: `Due ${short}`, tone: completed ? undefined : "danger" };
  }
  return { label: `Due ${short}` };
}

function formatTime(value: string) {
  const [h, m] = value.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return value;
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatDuration(value: number | string) {
  const total = Number(value);
  if (!total) return null;
  if (total < 60) return `${total} min`;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

function buildMetadata(task: SimpleTask): Meta[] {
  const items: (Meta | null)[] = [
    task.priority !== "medium"
      ? {
          label: `${task.priority[0].toUpperCase()}${task.priority.slice(1)} priority`,
        }
      : null,
    task.dueDate ? formatDue(task.dueDate, task.completed) : null,
    task.category ? { label: task.category } : null,
    task.startTime
      ? {
          label: task.endTime
            ? `${formatTime(task.startTime)} – ${formatTime(task.endTime)}`
            : formatTime(task.startTime),
        }
      : null,
    task.duration ? { label: formatDuration(task.duration) ?? "" } : null,
    task.repeat !== "none"
      ? { label: REPEATS.find((r) => r.value === task.repeat)?.label ?? "" }
      : null,
    task.reminder ? { label: "Reminder" } : null,
    task.streakEnabled ? { label: "Streak" } : null,
    task.addToCalendar ? { label: "On calendar" } : null,
  ];
  return items.filter((item): item is Meta => Boolean(item?.label));
}

function SettingRow({
  title,
  hint,
  checked,
  onCheckedChange,
}: {
  title: string;
  hint?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex min-h-11 items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
      <span className="min-w-0">
        <span className="block text-sm font-medium">{title}</span>
        {hint && (
          <span className="mt-0.5 block text-xs text-muted-foreground">
            {hint}
          </span>
        )}
      </span>
      <Switch
        aria-label={title}
        checked={checked}
        onCheckedChange={onCheckedChange}
        className="h-7 w-12 shrink-0 [&_[data-slot=switch-thumb]]:size-5"
      />
    </label>
  );
}

/* ───────────── page ───────────── */

export default function SimpleTasksClientPage() {
  const { user } = useAuth();
  const { reportError, reportConfigurationError } = useSupabaseDataStatus();
  const [tasks, setTasks] = React.useState<SimpleTask[]>([]);
  const [filter, setFilter] = React.useState<Filter>("all");
  const [loadedUserId, setLoadedUserId] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [pendingIds, setPendingIds] = React.useState<Set<string>>(
    () => new Set()
  );
  const pendingActionIdsRef = React.useRef(new Set<string>());
  const taskActionQueueRef = React.useRef<Promise<void>>(Promise.resolve());
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [detailsOpen, setDetailsOpen] = React.useState(false);
  const [editingTaskId, setEditingTaskId] = React.useState<string | null>(null);
  const [draftTitle, setDraftTitle] = React.useState("");
  const [taskDetails, setTaskDetails] =
    React.useState<TaskDetailsDraft>(EMPTY_TASK_DETAILS);
  const draftInputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (!isSupabaseConfigured || !user?.id) return;

    let active = true;
    const userId = user.id;
    loadSimpleTasks(userId)
      .then((loadedTasks) => {
        if (active) setTasks(sortTasks(loadedTasks));
      })
      .catch((error: unknown) => {
        if (!active) return;
        setTasks([]);
        reportError(error);
      })
      .finally(() => {
        if (active) setLoadedUserId(userId);
      });

    return () => {
      active = false;
    };
  }, [reportError, user?.id]);

  // Focus the title input whenever the task overlay opens.
  React.useEffect(() => {
    if (!drawerOpen) return;
    const frame = requestAnimationFrame(() => {
      draftInputRef.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [drawerOpen]);

  const currentUserId = user?.id;
  const loading =
    isSupabaseConfigured &&
    Boolean(currentUserId) &&
    loadedUserId !== currentUserId;
  const currentTasks =
    currentUserId && loadedUserId === currentUserId ? tasks : EMPTY_TASKS;
  const remainingCount = currentTasks.filter((task) => !task.completed).length;
  const totalCount = currentTasks.length;
  const doneCount = totalCount - remainingCount;
  const progress = totalCount ? Math.round((doneCount / totalCount) * 100) : 0;

  const visibleTasks = currentTasks.filter((task) =>
    filter === "all"
      ? true
      : filter === "active"
        ? !task.completed
        : task.completed
  );

  const filters = [
    { key: "all", label: "All", count: totalCount },
    { key: "active", label: "Active", count: remainingCount },
    { key: "done", label: "Done", count: doneCount },
  ] as const;

  function enqueueTaskAction<T>(
    taskId: string | null,
    action: () => Promise<T>
  ): Promise<T> | null {
    if (taskId) {
      if (pendingActionIdsRef.current.has(taskId)) return null;
      pendingActionIdsRef.current.add(taskId);
      setPendingIds(new Set(pendingActionIdsRef.current));
    }

    const queuedAction = taskActionQueueRef.current.then(action, action);
    taskActionQueueRef.current = queuedAction.then(
      () => {
        if (!taskId) return;
        pendingActionIdsRef.current.delete(taskId);
        setPendingIds(new Set(pendingActionIdsRef.current));
      },
      () => {
        if (!taskId) return;
        pendingActionIdsRef.current.delete(taskId);
        setPendingIds(new Set(pendingActionIdsRef.current));
      }
    );
    return queuedAction;
  }

  async function handleSaveTask(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedTitle = draftTitle.trim();
    if (!trimmedTitle || saving || loading) return;
    const parsedDuration = Number(taskDetails.duration);
    if (
      taskDetails.duration &&
      (!Number.isInteger(parsedDuration) || parsedDuration < 1)
    ) {
      toast.error("Duration must be a positive whole number of minutes.");
      setDetailsOpen(true);
      return;
    }
    if (
      taskDetails.startTime &&
      taskDetails.endTime &&
      taskDetails.endTime <= taskDetails.startTime
    ) {
      toast.error("End time must be after the start time.");
      setDetailsOpen(true);
      return;
    }
    if (!isSupabaseConfigured) {
      reportConfigurationError();
      return;
    }
    if (!user?.id) {
      toast.error("Sign in to save tasks.");
      return;
    }

    const existingTask = editingTaskId
      ? tasks.find((task) => task.id === editingTaskId)
      : undefined;
    if (editingTaskId && !existingTask) {
      toast.error("This task is no longer available.");
      return;
    }

    const createdAt = new Date().toISOString();
    const task: SimpleTask = {
      id: existingTask?.id ?? crypto.randomUUID(),
      title: trimmedTitle,
      completed: existingTask?.completed ?? false,
      priority: taskDetails.priority,
      notes: taskDetails.notes.trim() || undefined,
      category: taskDetails.category,
      dueDate: taskDetails.dueDate || undefined,
      startTime: taskDetails.startTime || undefined,
      endTime: taskDetails.endTime || undefined,
      duration: taskDetails.duration ? parsedDuration : undefined,
      repeat: taskDetails.repeat,
      reminder: taskDetails.reminder,
      streakEnabled: taskDetails.streakEnabled,
      addToCalendar: taskDetails.addToCalendar,
      createdAt: existingTask?.createdAt ?? createdAt,
      updatedAt: createdAt,
    };

    setSaving(true);
    try {
      const action = enqueueTaskAction(existingTask?.id ?? null, () =>
        saveSimpleTask(user.id, task)
      );
      if (!action) return;
      await action;
      setTasks((current) =>
        existingTask
          ? sortTasks(current.map((item) => (item.id === task.id ? task : item)))
          : sortTasks([task, ...current])
      );
      useCalendarStore.getState().setSimpleTask(task);
      if (existingTask) toast.success("Task updated.");
      setDraftTitle("");
      setTaskDetails(EMPTY_TASK_DETAILS);
      setDetailsOpen(false);
      setEditingTaskId(null);
      setDrawerOpen(false);
    } catch (error) {
      reportError(error);
    } finally {
      setSaving(false);
    }
  }

  function handleToggleTask(task: SimpleTask, completed: boolean) {
    if (!user?.id || pendingActionIdsRef.current.has(task.id)) return;
    const updatedTask = {
      ...task,
      completed,
      updatedAt: new Date().toISOString(),
    };

    const action = enqueueTaskAction(task.id, () =>
      saveSimpleTask(user.id, updatedTask)
    );
    if (!action) return;
    setTasks((current) =>
      current.map((item) => (item.id === task.id ? updatedTask : item))
    );
    useCalendarStore.getState().setSimpleTask(updatedTask);
    void action.catch((error: unknown) => {
      setTasks((current) =>
        current.map((item) => (item.id === task.id ? task : item))
      );
      useCalendarStore.getState().setSimpleTask(task);
      reportError(error);
    });
  }

  function handleRestoreTask(task: SimpleTask) {
    if (!user?.id) return;
    const userId = user.id;
    const action = enqueueTaskAction(null, () => saveSimpleTask(userId, task));
    if (!action) return;
    void action
      .then(() => {
        setTasks((current) =>
          current.some((item) => item.id === task.id)
            ? current
            : sortTasks([...current, task])
        );
        useCalendarStore.getState().setSimpleTask(task);
      })
      .catch((error: unknown) => {
        reportError(error);
      });
  }

  function handleDeleteTask(task: SimpleTask) {
    if (!user?.id || pendingActionIdsRef.current.has(task.id)) return;
    const action = enqueueTaskAction(task.id, () =>
      removeSimpleTask(user.id, task.id)
    );
    if (!action) return;

    void action
      .then(() => {
        setTasks((current) => current.filter((item) => item.id !== task.id));
        useCalendarStore.getState().setSimpleTask({
          ...task,
          addToCalendar: false,
        });
        toast("Task deleted", {
          action: { label: "Undo", onClick: () => handleRestoreTask(task) },
        });
      })
      .catch((error: unknown) => {
        reportError(error);
      });
  }

  const openAddDrawer = () => {
    setDraftTitle("");
    setTaskDetails(EMPTY_TASK_DETAILS);
    setEditingTaskId(null);
    setDetailsOpen(false);
    setDrawerOpen(true);
  };

  const openEditTask = (task: SimpleTask) => {
    setDraftTitle(task.title);
    setTaskDetails({
      priority: task.priority,
      notes: task.notes ?? "",
      category: task.category,
      dueDate: task.dueDate ?? "",
      startTime: task.startTime ?? "",
      endTime: task.endTime ?? "",
      duration: task.duration ? String(task.duration) : "",
      repeat: task.repeat,
      reminder: task.reminder,
      streakEnabled: task.streakEnabled,
      addToCalendar: task.addToCalendar === true,
    });
    setEditingTaskId(task.id);
    setDetailsOpen(true);
    setDrawerOpen(true);
  };

  const updateTaskDetails = <K extends keyof TaskDetailsDraft>(
    key: K,
    value: TaskDetailsDraft[K]
  ) => {
    setTaskDetails((current) => ({ ...current, [key]: value }));
  };

  return (
    <div className="mx-auto w-full max-w-5xl space-y-2.5 pt-0 pb-3">
      <header className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border/70 pb-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <ListChecks className="size-4" />
          </div>
          <div className="min-w-0">
            <h1 className="font-heading text-lg font-semibold tracking-tight sm:text-xl">
              Tasks
            </h1>
            <p
              className="min-w-0 text-[11px] text-muted-foreground"
              aria-live="polite"
            >
              {remainingCount === 0
                ? "You're all caught up"
                : `${remainingCount} ${remainingCount === 1 ? "task" : "tasks"} to do`}
            </p>
          </div>
        </div>
        <Button type="button" size="sm" onClick={openAddDrawer}>
          <Plus className="size-4" />
          Add task
        </Button>
      </header>

      {!isSupabaseConfigured && (
        <div
          className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-2.5 text-sm text-destructive sm:p-3"
          role="alert"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          Connect Supabase to save your tasks.
        </div>
      )}

      <div
        className="h-2.5 w-full overflow-hidden rounded-full bg-muted/80"
        role="progressbar"
        aria-valuenow={progress}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuetext={`${progress}% complete`}
        aria-label="Task completion"
      >
        <motion.div
          className="h-full rounded-full bg-primary"
          initial={false}
          animate={{ width: `${progress}%` }}
          transition={{ type: "spring", stiffness: 120, damping: 20 }}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Filter tasks"
          className="inline-flex max-w-full flex-wrap gap-1 rounded-xl bg-muted p-1"
        >
          {filters.map((f) => {
            const active = filter === f.key;
            return (
              <button
                key={f.key}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(f.key)}
                className={
                  active
                    ? "min-h-8 rounded-lg bg-primary/15 px-3 text-xs font-semibold text-primary shadow-sm sm:text-sm"
                    : "min-h-8 rounded-lg px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-background/60 hover:text-foreground sm:text-sm"
                }
              >
                {f.label}
                <span
                  className={
                    active
                      ? "ml-1.5 tabular-nums text-primary/80"
                      : "ml-1.5 tabular-nums text-muted-foreground"
                  }
                >
                  {f.count}
                </span>
              </button>
            );
          })}
        </div>
        <p className="text-xs tabular-nums text-muted-foreground">
          {progress}% complete
        </p>
      </div>

      <section
        aria-label="Your tasks"
        aria-busy={loading}
        className="space-y-2"
      >
        {loading ? (
          <div
            className="overflow-hidden rounded-xl border bg-card shadow-sm"
            aria-label="Loading tasks"
          >
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="flex min-h-12 items-center gap-3 border-b py-1.5 pl-2 pr-3 last:border-b-0 sm:min-h-11 sm:pl-3 sm:pr-3.5"
              >
                <div className="size-6 animate-pulse rounded-md bg-muted" />
                <div className="h-3.5 w-2/3 animate-pulse rounded bg-muted" />
              </div>
            ))}
          </div>
        ) : visibleTasks.length ? (
          <ul className="overflow-hidden rounded-xl border border-border/60 bg-card/60 shadow-sm">
            <AnimatePresence initial={false}>
              {visibleTasks.map((task) => {
                const pending = pendingIds.has(task.id);
                const metadata = buildMetadata(task);
                const toggleLabel = `Mark ${task.title} as ${
                  task.completed ? "incomplete" : "complete"
                }`;

                return (
                  <motion.li
                    key={task.id}
                    layout="position"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: pending ? 0.6 : 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2 }}
                    className={
                      task.completed
                        ? "group border-b bg-primary/[0.08] transition-colors last:border-b-0"
                        : "group border-b bg-muted/25 transition-colors last:border-b-0"
                    }
                  >
                    <div
                      className={
                        task.completed
                          ? "flex min-h-12 items-center gap-2.5 py-1.5 pl-2 pr-2 transition-colors hover:bg-primary/[0.13] sm:min-h-11 sm:py-1 sm:pl-3 sm:pr-3.5"
                          : "flex min-h-12 items-center gap-2.5 py-1.5 pl-2 pr-2 transition-colors hover:bg-primary/[0.06] sm:min-h-11 sm:py-1 sm:pl-3 sm:pr-3.5"
                      }
                    >
                      <TaskCheckbox
                        checked={task.completed}
                        disabled={pending}
                        onCheckedChange={(checked) =>
                          handleToggleTask(task, checked === true)
                        }
                        aria-label={toggleLabel}
                        className="size-10 sm:size-8"
                      />

                      <div className="min-w-0 flex-1">
                        {/* Bigger tap target for the title. The checkbox is the
                            accessible control, so this one is hidden from
                            keyboard and screen readers to avoid a duplicate. */}
                        <button
                          type="button"
                          tabIndex={-1}
                          aria-hidden="true"
                          disabled={pending}
                          onClick={() =>
                            handleToggleTask(task, !task.completed)
                          }
                          className={
                            task.completed
                              ? "block max-w-full break-words text-left text-sm text-muted-foreground line-through decoration-muted-foreground/70 decoration-2"
                              : "block max-w-full break-words text-left text-sm font-medium"
                          }
                        >
                          {task.title}
                        </button>

                        {metadata.length > 0 && (
                          <ul className="mt-1 flex flex-wrap gap-1">
                            {metadata.map((item) => (
                              <li
                                key={item.label}
                                className={
                                  item.tone === "danger"
                                    ? "rounded-full bg-destructive/10 px-1.5 py-0.5 text-[11px] leading-tight text-destructive"
                                    : "rounded-full bg-muted px-1.5 py-0.5 text-[11px] leading-tight text-muted-foreground"
                                }
                              >
                                {item.label}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      <DropdownMenu>
                        <DropdownMenuTrigger
                          render={
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              disabled={pending}
                              aria-label={`More actions for ${task.title}`}
                              title="Task actions"
                              className="size-9 shrink-0 rounded-lg text-muted-foreground hover:bg-muted sm:size-8"
                            >
                              <MoreVertical className="size-4" />
                            </Button>
                          }
                        />
                        <DropdownMenuContent align="end" className="w-40">
                          <DropdownMenuItem
                            disabled={pending}
                            onClick={() => openEditTask(task)}
                          >
                            <Pencil />
                            Edit task
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            variant="destructive"
                            disabled={pending}
                            onClick={() => handleDeleteTask(task)}
                          >
                            <Trash2 />
                            Delete task
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        ) : (
          <div className="flex flex-col items-center rounded-xl border border-dashed px-4 py-7 text-center">
            <div className="mb-2 flex size-9 items-center justify-center rounded-full bg-muted text-muted-foreground">
              {totalCount > 0 && filter !== "done" ? (
                <CheckCircle2 className="size-5" />
              ) : (
                <ListChecks className="size-5" />
              )}
            </div>
            <p className="text-sm font-medium">
              {totalCount === 0
                ? "No tasks yet"
                : filter === "done"
                  ? "Nothing completed yet"
                  : "You're all caught up"}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {totalCount === 0
                ? "Add your first task to get started."
                : filter === "done"
                  ? "Completed tasks will show up here."
                  : "You have no tasks left to do."}
            </p>
          </div>
        )}
      </section>

      <ResponsiveOverlay
        open={drawerOpen}
        onOpenChange={(open) => {
          setDrawerOpen(open);
          if (!open) {
            setDetailsOpen(false);
            setEditingTaskId(null);
          }
        }}
        title={
          editingTaskId
            ? "Edit task"
            : detailsOpen
              ? "Task details"
              : "New task"
        }
        description={
          editingTaskId
            ? "Update the task details below."
            : detailsOpen
              ? "Set a priority, schedule, and other details."
              : "Type a task and add it to your list."
        }
        className={
          detailsOpen
            ? "h-[88dvh] max-h-[88dvh] rounded-t-3xl sm:h-auto sm:max-h-[calc(100dvh-2rem)] sm:max-w-xl sm:rounded-3xl"
            : "rounded-t-3xl sm:max-w-xl sm:rounded-3xl"
        }
      >
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={detailsOpen ? "details" : "composer"}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
              className="flex min-h-0 w-full flex-1 flex-col"
            >
              {detailsOpen ? (
                <form
                  onSubmit={handleSaveTask}
                  className="flex min-h-0 flex-1 flex-col"
                >
                  <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 pb-4 sm:px-5">
                    <label className="flex flex-col gap-2 text-sm font-medium">
                      Task title
                      <Input
                        ref={draftInputRef}
                        value={draftTitle}
                        onChange={(event) => setDraftTitle(event.target.value)}
                        placeholder="What needs to get done?"
                        maxLength={160}
                        required
                        autoFocus
                        className="h-11 text-base"
                      />
                    </label>

                    <fieldset className="space-y-2">
                      <legend className="text-sm font-medium">Priority</legend>
                      <div className="grid grid-cols-3 gap-2">
                        {(["low", "medium", "high"] as const).map(
                          (priority) => (
                            <Button
                              key={priority}
                              type="button"
                              variant={
                                taskDetails.priority === priority
                                  ? "default"
                                  : "outline"
                              }
                              aria-pressed={taskDetails.priority === priority}
                              onClick={() =>
                                updateTaskDetails("priority", priority)
                              }
                              className="min-h-11 capitalize"
                            >
                              {priority}
                            </Button>
                          )
                        )}
                      </div>
                    </fieldset>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <label className="flex min-w-0 flex-col gap-2 text-sm font-medium">
                        Due date
                        <Input
                          type="date"
                          value={taskDetails.dueDate}
                          onChange={(event) =>
                            updateTaskDetails("dueDate", event.target.value)
                          }
                          className="h-11 min-w-0 text-base"
                        />
                      </label>
                      <label className="flex min-w-0 flex-col gap-2 text-sm font-medium">
                        Repeat
                        <select
                          value={taskDetails.repeat}
                          onChange={(event) =>
                            updateTaskDetails(
                              "repeat",
                              event.target.value as Repeat
                            )
                          }
                          className={SELECT_CLASS}
                        >
                          {REPEATS.map((repeat) => (
                            <option key={repeat.value} value={repeat.value}>
                              {repeat.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      <label className="flex min-w-0 flex-col gap-2 text-sm font-medium">
                        Start time
                        <Input
                          type="time"
                          value={taskDetails.startTime}
                          onChange={(event) =>
                            updateTaskDetails("startTime", event.target.value)
                          }
                          className="h-11 min-w-0 text-base"
                        />
                      </label>
                      <label className="flex min-w-0 flex-col gap-2 text-sm font-medium">
                        End time
                        <Input
                          type="time"
                          min={taskDetails.startTime || undefined}
                          value={taskDetails.endTime}
                          onChange={(event) =>
                            updateTaskDetails("endTime", event.target.value)
                          }
                          className="h-11 min-w-0 text-base"
                        />
                      </label>
                      <label className="col-span-2 flex min-w-0 flex-col gap-2 text-sm font-medium sm:col-span-1">
                        Duration (min)
                        <Input
                          type="number"
                          inputMode="numeric"
                          min={1}
                          step={1}
                          value={taskDetails.duration}
                          onChange={(event) =>
                            updateTaskDetails("duration", event.target.value)
                          }
                          placeholder="Optional"
                          className="h-11 min-w-0 text-base"
                        />
                      </label>
                    </div>

                    <label className="flex flex-col gap-2 text-sm font-medium">
                      Category
                      <select
                        value={taskDetails.category}
                        onChange={(event) =>
                          updateTaskDetails("category", event.target.value)
                        }
                        className={SELECT_CLASS}
                      >
                        <option value="">None</option>
                        {CATEGORIES.map((category) => (
                          <option key={category} value={category}>
                            {category}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="flex flex-col gap-2 text-sm font-medium">
                      Notes
                      <Textarea
                        value={taskDetails.notes}
                        onChange={(event) =>
                          updateTaskDetails("notes", event.target.value)
                        }
                        rows={3}
                        placeholder="Add anything that helps you get it done"
                        className="min-h-24 text-base"
                      />
                    </label>

                    <div className="divide-y divide-border/70 rounded-xl border p-4">
                      <SettingRow
                        title="Reminder"
                        checked={taskDetails.reminder}
                        onCheckedChange={(checked) =>
                          updateTaskDetails("reminder", checked)
                        }
                      />
                      <SettingRow
                        title="Track streak"
                        checked={taskDetails.streakEnabled}
                        onCheckedChange={(checked) =>
                          updateTaskDetails("streakEnabled", checked)
                        }
                      />
                      <SettingRow
                        title="Add to calendar"
                        hint="Uses the due date, or today if none is set."
                        checked={taskDetails.addToCalendar}
                        onCheckedChange={(checked) =>
                          updateTaskDetails("addToCalendar", checked)
                        }
                      />
                    </div>
                  </div>

                  <div className="flex shrink-0 gap-2 border-t px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        if (editingTaskId) {
                          setDrawerOpen(false);
                          setDetailsOpen(false);
                          setEditingTaskId(null);
                        } else {
                          setDetailsOpen(false);
                        }
                      }}
                      className="min-h-11 shrink-0"
                    >
                      <ChevronLeft className="size-4" />
                      {editingTaskId ? "Cancel" : "Back"}
                    </Button>
                    <Button
                      type="submit"
                      disabled={loading || saving || !draftTitle.trim()}
                      className="min-h-11 min-w-0 flex-1"
                    >
                      {saving ? (
                        <Loader2 className="size-4 animate-spin [animation-duration:500ms]" />
                      ) : (
                        editingTaskId ? (
                          <CheckCircle2 className="size-4" />
                        ) : (
                          <Plus className="size-4" />
                        )
                      )}
                      {editingTaskId ? "Save changes" : "Add task"}
                    </Button>
                  </div>
                </form>
              ) : (
                <form
                  onSubmit={handleSaveTask}
                  className="grid grid-cols-[minmax(0,1fr)_44px] items-start gap-2 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5"
                >
                  <div className="relative min-w-0">
                    <Input
                      ref={draftInputRef}
                      value={draftTitle}
                      onChange={(event) => setDraftTitle(event.target.value)}
                      placeholder="What needs to get done?"
                      aria-label="New task title"
                      maxLength={160}
                      required
                      autoFocus
                      className="h-11 w-full min-w-0 rounded-2xl border-border bg-background pr-12 text-base shadow-none placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-primary/30"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="More task options"
                      title="More options"
                      onClick={() => setDetailsOpen(true)}
                      className="absolute right-1 top-1/2 size-10 -translate-y-1/2 rounded-lg text-muted-foreground"
                    >
                      <SlidersHorizontal className="size-5" />
                    </Button>
                  </div>

                  <label className="col-start-1 inline-flex min-h-8 items-center gap-2 pl-1 text-xs font-medium text-muted-foreground">
                    <Checkbox
                      checked={taskDetails.addToCalendar}
                      onCheckedChange={(checked) =>
                        updateTaskDetails("addToCalendar", checked === true)
                      }
                    />
                    <span>Add to calendar</span>
                  </label>

                  <Button
                    type="submit"
                    aria-label={saving ? "Adding task" : "Add task"}
                    title="Add task"
                    className="col-start-2 row-span-2 row-start-1 h-11 w-full min-w-11 rounded-full p-0 text-sm shadow-none"
                    disabled={loading || saving || !draftTitle.trim()}
                  >
                    {saving ? (
                      <Loader2 className="size-4 animate-spin [animation-duration:500ms]" />
                    ) : (
                      <ArrowRight className="size-5" />
                    )}
                  </Button>
                </form>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </ResponsiveOverlay>
    </div>
  );
}