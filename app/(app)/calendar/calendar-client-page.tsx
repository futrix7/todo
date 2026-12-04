"use client";

import * as React from "react";
import {
  ChevronLeft,
  ChevronRight,
  Clock3,
  ListTodo,
  Plus,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { dateKey } from "@/lib/date-utils";
import type { Task, TaskCompletion } from "@/lib/types";
import {
  TaskEditorDialog,
  taskFromForm,
  type TaskFormValues,
} from "@/components/task-editor-dialog";
import {
  isSupabaseConfigured,
  loadCompletions,
  loadTasks,
  removeCompletion,
  saveCompletion,
  saveTask,
} from "@/lib/supabase/task-data";
import { useTodayKey } from "@/lib/use-local-storage";
import { useIsMobile } from "@/hooks/use-mobile";
import { useSupabaseDataStatus } from "@/components/supabase-data-provider";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { PageLoadingSkeleton } from "@/components/page-loading-skeleton";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTH_FORMAT = new Intl.DateTimeFormat(undefined, {
  month: "long",
  year: "numeric",
});
const MONTH_SHORT = new Intl.DateTimeFormat(undefined, { month: "short" });
const DAY_FORMAT = new Intl.DateTimeFormat(undefined, {
  weekday: "long",
  month: "long",
  day: "numeric",
});

const PRIORITY_STYLES: Record<Task["priority"], string> = {
  high: "border-rose-500/25 bg-rose-500/10 text-rose-600 dark:text-rose-300",
  medium: "border-amber-500/25 bg-amber-500/10 text-amber-600 dark:text-amber-300",
  low: "border-sky-500/25 bg-sky-500/10 text-sky-600 dark:text-sky-300",
};

/* ───────────── layout math for day-cell chips ─────────────
   Cell = p-1.5 (12) + date bubble h-8 (32) + gap-1 (4) = 48px overhead.
   Chip = h-5 (20) + gap-0.5 (2). "+N more" row = h-4 (16).          */
const CELL_OVERHEAD = 48;
const CHIP_STEP = 22;
const MORE_HEIGHT = 16;
const DEFAULT_ROW_HEIGHT = 120;

function visibleChipCount(total: number, rowHeight: number) {
  const avail = rowHeight - CELL_OVERHEAD - 2;
  const fitAll = Math.max(0, Math.floor((avail + 2) / CHIP_STEP));
  if (total <= fitAll) return total;
  return Math.max(0, Math.floor((avail - MORE_HEIGHT) / CHIP_STEP));
}

/* ───────────── date helpers ───────────── */

function localDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}

function monthDates(month: Date) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1, 12);
  const offset = (first.getDay() + 6) % 7;
  const start = new Date(first);
  start.setDate(first.getDate() - offset);
  const last = new Date(month.getFullYear(), month.getMonth() + 1, 0, 12);
  const count = Math.ceil((offset + last.getDate()) / 7) * 7;
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    return date;
  });
}

function isScheduledOn(task: Task, date: string) {
  const anchor = task.dueDate ?? task.createdAt;
  if (date < anchor) return false;
  if (task.repeat === "none") return date === anchor;

  const day = localDate(date);
  const anchorDate = localDate(anchor);
  switch (task.repeat) {
    case "daily":
      return true;
    case "weekdays":
      return day.getDay() !== 0 && day.getDay() !== 6;
    case "weekly":
      return day.getDay() === anchorDate.getDay();
    case "monthly":
      return day.getDate() === anchorDate.getDate();
  }
}

function formatTime(value: string) {
  const [h, m] = value.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return value;
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatDuration(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/* ───────────── shared day task list (popover + drawer) ───────────── */

function DayTaskList({
  tasks,
  dateStr,
  isComplete,
  savingTaskId,
  onToggle,
  className,
}: {
  tasks: Task[];
  dateStr: string;
  isComplete: (task: Task, date: string) => boolean;
  savingTaskId: string | null;
  onToggle: (task: Task, date: string) => void;
  className?: string;
}) {
  if (tasks.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
        <ListTodo className="size-5 text-muted-foreground/60" />
        <p className="text-sm text-muted-foreground">
          Nothing planned for this day.
        </p>
      </div>
    );
  }

  return (
    <ul className={cn("overscroll-contain", className)}>
      {tasks.map((task) => {
        const completed = isComplete(task, dateStr);
        return (
          <li
            key={task.id}
            className="flex items-start gap-3 border-b border-border/60 bg-muted/70 px-4 py-3 transition-colors last:border-b-0 hover:bg-muted"
          >
            <Checkbox
              checked={completed}
              disabled={savingTaskId === task.id}
              onCheckedChange={() => onToggle(task, dateStr)}
              aria-label={`${completed ? "Uncomplete" : "Complete"} ${task.title}`}
              className="mt-0.5"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <p
                  className={cn(
                    "min-w-0 break-words text-sm font-medium leading-5",
                    completed && "text-muted-foreground line-through"
                  )}
                >
                  {task.title}
                </p>
                {task.startTime && (
                  <span className="flex shrink-0 items-center gap-1 text-xs tabular-nums text-muted-foreground">
                    <Clock3 className="size-3" />
                    {formatTime(task.startTime)}
                    {task.duration ? ` · ${formatDuration(task.duration)}` : ""}
                  </span>
                )}
              </div>
              {task.notes && (
                <p className="mt-1 line-clamp-2 whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground">
                  {task.notes}
                </p>
              )}
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                <span
                  className={cn(
                    "rounded-full border px-2 py-0.5 font-medium capitalize",
                    PRIORITY_STYLES[task.priority]
                  )}
                >
                  {task.priority}
                </span>
                {task.repeat !== "none" && (
                  <span className="rounded-full border border-border bg-muted px-2 py-0.5 capitalize text-muted-foreground">
                    {task.repeat}
                  </span>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/* ───────────── page ───────────── */

export default function CalendarClientPage() {
  const { user } = useAuth();
  const todayKey = useTodayKey();
  const { reportError, schemaUnavailable } = useSupabaseDataStatus();
  const [month, setMonth] = React.useState<Date | null>(null);
  const [selectedDate, setSelectedDate] = React.useState("");
  const [tasks, setTasks] = React.useState<Task[]>([]);
  const [completions, setCompletions] = React.useState<TaskCompletion[]>([]);
  const [loadedUserId, setLoadedUserId] = React.useState<string | null>(null);
  const [savingTaskId, setSavingTaskId] = React.useState<string | null>(null);
  const [addTaskDialogOpen, setAddTaskDialogOpen] = React.useState(false);
  const [savingNewTask, setSavingNewTask] = React.useState(false);
  const [openDayKey, setOpenDayKey] = React.useState<string | null>(null);
  const [cellSize, setCellSize] = React.useState<number | null>(null);
  const rowHeight = cellSize ?? DEFAULT_ROW_HEIGHT;
  const gridRef = React.useRef<HTMLDivElement>(null);
  const isMobile = useIsMobile();

  React.useEffect(() => {
    if (!user?.id || !isSupabaseConfigured || schemaUnavailable) {
      return;
    }
    let active = true;
    Promise.all([loadTasks(user.id), loadCompletions(user.id)])
      .then(([remoteTasks, remoteCompletions]) => {
        if (!active) return;
        setTasks(remoteTasks);
        setCompletions(remoteCompletions);
        setLoadedUserId(user.id);
      })
      .catch((error: unknown) => {
        if (!active) return;
        reportError(error);
        setLoadedUserId(user.id);
      });
    return () => {
      active = false;
    };
  }, [reportError, schemaUnavailable, user?.id]);

  const activeMonth = React.useMemo(
    () => month ?? (todayKey ? localDate(todayKey) : new Date(2000, 0, 1, 12)),
    [month, todayKey]
  );
  const activeDate = selectedDate || todayKey;
  const loaded = Boolean(user?.id && loadedUserId === user.id);
  const dates = React.useMemo(() => monthDates(activeMonth), [activeMonth]);
  const weekCount = Math.max(1, dates.length / 7);

  // Measure each square calendar row so task chips stay within the cell.
  React.useEffect(() => {
    const el = gridRef.current;
    if (!el) return;
    const measure = () => {
      if (el.clientWidth === 0) return;
      const next = el.clientWidth / 7;
      setCellSize((current) => (current === next ? current : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [weekCount]);

  const completionKeys = React.useMemo(
    () =>
      new Set(
        completions.map((item) => `${item.taskId}:${item.completedOn}`)
      ),
    [completions]
  );
  const tasksByDate = React.useMemo(() => {
    const byDate = new Map<string, Task[]>();
    for (const date of dates) {
      const key = dateKey(date);
      byDate.set(
        key,
        tasks.filter((task) => isScheduledOn(task, key))
      );
    }
    return byDate;
  }, [dates, tasks]);
  const isComplete = (task: Task, date: string) =>
    completionKeys.has(`${task.id}:${date}`) ||
    (task.repeat === "none" &&
      task.completed &&
      (task.lastCompletedOn === date || (!task.lastCompletedOn && task.dueDate === date)));

  function moveMonth(amount: number) {
    setOpenDayKey(null);
    setMonth((current) =>
      new Date(
        (current ?? activeMonth).getFullYear(),
        (current ?? activeMonth).getMonth() + amount,
        1,
        12
      )
    );
  }

  function goToToday() {
    if (!todayKey) return;
    setOpenDayKey(null);
    const today = localDate(todayKey);
    setMonth(new Date(today.getFullYear(), today.getMonth(), 1, 12));
    setSelectedDate(todayKey);
  }

  function openAddTaskDialog() {
    setOpenDayKey(null);
    setSelectedDate(activeDate);
    setAddTaskDialogOpen(true);
  }

  function selectDay(date: Date, key: string) {
    setSelectedDate(key);
    if (
      date.getMonth() !== activeMonth.getMonth() ||
      date.getFullYear() !== activeMonth.getFullYear()
    ) {
      setMonth(new Date(date.getFullYear(), date.getMonth(), 1, 12));
    }
  }

  async function toggleTask(task: Task, date: string) {
    if (!user?.id || !date || savingTaskId) return;
    const completed = isComplete(task, date);
    const nextCompleted = !completed;
    const previousCompletions = completions;
    const updatedTask: Task = {
      ...task,
      completed:
        task.repeat === "none" && (task.dueDate ?? task.createdAt) === date
          ? nextCompleted
          : task.completed,
      lastCompletedOn: nextCompleted ? date : task.lastCompletedOn,
    };

    setSavingTaskId(task.id);
    setCompletions((current) =>
      nextCompleted
        ? [
            ...current,
            {
              taskId: task.id,
              completedOn: date,
              completedAt: new Date().toISOString(),
            },
          ]
        : current.filter(
            (item) => item.taskId !== task.id || item.completedOn !== date
          )
    );
    if (task.repeat === "none") {
      setTasks((current) =>
        current.map((item) => (item.id === task.id ? updatedTask : item))
      );
    }

    try {
      if (nextCompleted) {
        await saveCompletion(user.id, {
          taskId: task.id,
          completedOn: date,
          completedAt: new Date().toISOString(),
        });
      } else {
        await removeCompletion(user.id, task.id, date);
      }
      if (task.repeat === "none") await saveTask(user.id, updatedTask);
    } catch (error) {
      setCompletions(previousCompletions);
      reportError(error);
      try {
        const [freshTasks, freshCompletions] = await Promise.all([
          loadTasks(user.id),
          loadCompletions(user.id),
        ]);
        setTasks(freshTasks);
        setCompletions(freshCompletions);
      } catch (refreshError) {
        reportError(refreshError);
      }
    } finally {
      setSavingTaskId(null);
    }
  }

  async function addTask(form: TaskFormValues) {
    if (!user?.id || !activeDate || savingNewTask) return;
    if (schemaUnavailable) return;
    const task = taskFromForm(form);

    setSavingNewTask(true);
    try {
      if (!isSupabaseConfigured) {
        throw new Error("Supabase must be configured to save calendar tasks.");
      }
      await saveTask(user.id, task);
      setTasks((current) => [task, ...current]);
      setAddTaskDialogOpen(false);
      toast.success("Task added to your calendar.");
    } catch (error) {
      reportError(error);
    } finally {
      setSavingNewTask(false);
    }
  }

  if (!isSupabaseConfigured) {
    return (
      <div className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">
        Connect Supabase to load your calendar and tasks.
      </div>
    );
  }
  if (schemaUnavailable) {
    return (
      <div
        className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
        role="alert"
      >
        Calendar data is unavailable. Check that the Supabase task migrations have
        been applied.
      </div>
    );
  }
  if (!loaded) {
    return <PageLoadingSkeleton label="Loading your calendar" variant="calendar" />;
  }

  const monthName = MONTH_FORMAT.format(activeMonth);

  let monthScheduledCount = 0;
  let monthCompletedCount = 0;
  for (const date of dates) {
    if (
      date.getMonth() !== activeMonth.getMonth() ||
      date.getFullYear() !== activeMonth.getFullYear()
    ) {
      continue;
    }
    const key = dateKey(date);
    const dayTasks = tasksByDate.get(key) ?? [];
    monthScheduledCount += dayTasks.length;
    monthCompletedCount += dayTasks.reduce(
      (count, task) => count + (isComplete(task, key) ? 1 : 0),
      0
    );
  }

  const openDay = openDayKey
    ? dates.find((d) => dateKey(d) === openDayKey)
    : undefined;
  const openDayTasks = openDayKey ? (tasksByDate.get(openDayKey) ?? []) : [];
  const openDayDone = openDayKey
    ? openDayTasks.reduce(
        (count, task) => count + (isComplete(task, openDayKey) ? 1 : 0),
        0
      )
    : 0;
  const activeDay = activeDate
    ? dates.find((date) => dateKey(date) === activeDate) ??
      localDate(activeDate)
    : null;
  const activeDayTasks = activeDate
    ? tasksByDate.get(activeDate) ??
      tasks.filter((task) => isScheduledOn(task, activeDate))
    : [];
  const activeDayDone = activeDate
    ? activeDayTasks.reduce(
        (count, task) => count + (isComplete(task, activeDate) ? 1 : 0),
        0
      )
    : 0;

  const cellClass = cn(
    "group relative flex min-h-0 min-w-0 flex-col items-stretch gap-0.5 overflow-hidden border-b border-r border-border/60 p-0.5 text-left transition-colors hover:bg-muted/40 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary sm:gap-1 sm:p-1.5"
  );

  return (
    <section className="min-h-[calc(100dvh-5rem)] w-full min-w-0 bg-background">
      <TaskEditorDialog
        open={addTaskDialogOpen}
        onOpenChange={setAddTaskDialogOpen}
        groups={[]}
        defaultDueDate={activeDate}
        onSave={addTask}
      />

      <div className="mx-auto grid w-full max-w-[1440px] grid-cols-1 items-start gap-3 px-2.5 py-2 sm:gap-4 sm:px-6 sm:py-4 md:grid-cols-[minmax(0,1.3fr)_minmax(16rem,0.9fr)] md:gap-4 lg:gap-6 lg:px-8">
        <div className="min-w-0 overflow-hidden rounded-xl border border-border/70 bg-card">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 sm:gap-3 sm:px-5 sm:py-3">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <Button
                type="button"
                variant="outline"
                className="h-8 rounded-full px-3 text-xs font-medium sm:h-9 sm:px-4 sm:text-sm"
                onClick={goToToday}
              >
                Today
              </Button>
              <div className="flex items-center">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-8 rounded-full sm:size-9"
                  aria-label="Previous month"
                  onClick={() => moveMonth(-1)}
                >
                  <ChevronLeft className="size-4 sm:size-5" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-8 rounded-full sm:size-9"
                  aria-label="Next month"
                  onClick={() => moveMonth(1)}
                >
                  <ChevronRight className="size-4 sm:size-5" />
                </Button>
              </div>
              <div className="min-w-0">
                <h2 className="truncate font-heading text-base font-normal sm:text-2xl">
                  {monthName}
                </h2>
                <p className="hidden text-xs text-muted-foreground sm:block">
                  {monthScheduledCount} scheduled
                  <span aria-hidden="true"> · </span>
                  {monthCompletedCount} done
                </p>
              </div>
            </div>
            <Button
              type="button"
              size="icon"
              aria-label="Add task"
              title="Add task"
              className="size-9 rounded-full md:hidden"
              disabled={!loaded}
              onClick={openAddTaskDialog}
            >
              <Plus className="size-4" />
            </Button>
            <Button
              type="button"
              className="hidden h-9 gap-1.5 rounded-full px-4 text-sm sm:flex md:hidden"
              disabled={!loaded}
              onClick={openAddTaskDialog}
            >
              <Plus className="size-4" />
              Add task
            </Button>
          </div>

          {/* Calendar */}
          <div className="border-t border-border/70">
            {/* Weekday labels */}
            <div className="grid grid-cols-7">
              {WEEKDAYS.map((day) => (
                <div
                  key={day}
                  className="py-1 text-center text-[10px] font-medium uppercase tracking-wide text-muted-foreground sm:py-2 sm:text-[11px]"
                >
                  <span className="sm:hidden">{day.slice(0, 1)}</span>
                  <span className="hidden sm:inline">{day.slice(0, 3)}</span>
                </div>
              ))}
            </div>

            {/* Days */}
            <div
              ref={gridRef}
              className="grid w-full grid-cols-7 border-l border-border/60 [grid-template-rows:repeat(var(--week-count),minmax(0,1fr))]"
              style={{
                "--week-count": weekCount,
                aspectRatio: `7 / ${weekCount}`,
                ...(cellSize === null
                  ? {}
                  : { height: `${cellSize * weekCount}px` }),
              } as React.CSSProperties}
            >
            {dates.map((date) => {
              const key = dateKey(date);
              const dayTasks = tasksByDate.get(key) ?? [];
              const isCurrentMonth = date.getMonth() === activeMonth.getMonth();
              const isToday = todayKey === key;
              const isSelected = activeDate === key;
              const label =
                date.getDate() === 1
                  ? `${MONTH_SHORT.format(date)} 1`
                  : date.getDate();

              const chipCount = visibleChipCount(dayTasks.length, rowHeight);
              const hiddenCount = dayTasks.length - chipCount;

              const cellStateClass = cn(
                cellClass,
                !isCurrentMonth && "text-muted-foreground/50",
                isSelected && !isToday && "bg-primary/[0.04]"
              );

              const dayCell = (
                <>
                  {/* Date number */}
                  <span className="flex shrink-0 justify-center">
                    <span
                      className={cn(
                        "flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-[11px] font-medium tabular-nums sm:h-8 sm:min-w-8 sm:px-1.5 sm:text-sm",
                        isToday &&
                          "bg-primary font-semibold text-primary-foreground",
                        isSelected && !isToday && "bg-primary/10 text-primary"
                      )}
                    >
                      {label}
                    </span>
                  </span>

                  {/* Desktop / tablet: event chips that always fit the cell */}
                  <span className="hidden min-h-0 min-w-0 flex-1 flex-col gap-0.5 overflow-hidden lg:flex">
                    {dayTasks.slice(0, chipCount).map((task) => {
                      const done = isComplete(task, key);
                      return (
                        <span
                          key={task.id}
                          title={task.title}
                          className={cn(
                            "flex h-5 min-w-0 shrink-0 items-center gap-1.5 overflow-hidden rounded px-1.5 text-[11px] leading-4 transition-colors",
                            done
                              ? "bg-muted/50 text-muted-foreground line-through"
                              : "bg-primary/20 text-foreground group-hover:bg-primary/25 dark:bg-primary/30 dark:group-hover:bg-primary/35"
                          )}
                        >
                          {task.startTime && !done && (
                            <span className="hidden shrink-0 tabular-nums text-muted-foreground xl:inline">
                              {formatTime(task.startTime)}
                            </span>
                          )}
                          <span className="min-w-0 flex-1 truncate font-medium">
                            {task.title}
                          </span>
                        </span>
                      );
                    })}
                    {hiddenCount > 0 && (
                      <span className="flex h-4 min-w-0 shrink-0 items-center truncate px-1.5 text-[11px] font-medium leading-4 text-primary">
                        {chipCount === 0
                          ? `${dayTasks.length} ${dayTasks.length === 1 ? "task" : "tasks"}`
                          : `+${hiddenCount} more`}
                      </span>
                    )}
                  </span>

                  {/* Mobile: dots */}
                  {dayTasks.length > 0 && (
                    <span
                      className="mt-auto flex shrink-0 justify-center gap-0.5 pb-0.5 lg:hidden sm:gap-1 sm:pb-1"
                      aria-hidden="true"
                    >
                      {dayTasks.slice(0, 3).map((task) => (
                        <span
                          key={task.id}
                          className={cn(
                            "size-1 rounded-full sm:size-1.5",
                            isComplete(task, key)
                              ? "bg-muted-foreground/40"
                              : "bg-primary"
                          )}
                        />
                      ))}
                    </span>
                  )}
                </>
              );

              const ariaLabel = `${DAY_FORMAT.format(date)}, ${dayTasks.length} ${
                dayTasks.length === 1 ? "task" : "tasks"
              }`;

              return (
                <button
                  key={key}
                  type="button"
                  aria-label={ariaLabel}
                  aria-pressed={isSelected}
                  onClick={() => {
                    setAddTaskDialogOpen(false);
                    selectDay(date, key);
                    if (isMobile) setOpenDayKey(key);
                  }}
                  className={cellStateClass}
                >
                  {dayCell}
                </button>
              );
            })}
          </div>
        </div>
        </div>

        <aside className="hidden min-w-0 flex-col overflow-hidden rounded-xl border border-border/70 bg-card md:flex">
          <div className="border-b border-border/70 px-4 py-4 sm:px-5">
            <div className="flex items-center gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                <ListTodo className="size-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Selected day
                </p>
                <h3 className="truncate text-base font-semibold">
                  {activeDay ? DAY_FORMAT.format(activeDay) : "Select a day"}
                </h3>
              </div>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              {activeDayDone} of {activeDayTasks.length}{" "}
              {activeDayTasks.length === 1 ? "task" : "tasks"} complete
            </p>
          </div>

          <DayTaskList
            tasks={activeDayTasks}
            dateStr={activeDate}
            isComplete={isComplete}
            savingTaskId={savingTaskId}
            onToggle={(task, d) => void toggleTask(task, d)}
            className="max-h-[min(60dvh,38rem)] overflow-y-auto"
          />

          <div className="border-t border-border/70 p-3">
            <Button
              type="button"
              className="w-full gap-1.5"
              disabled={!loaded || !activeDate}
              onClick={openAddTaskDialog}
            >
              <Plus className="size-4" />
              Add task for this day
            </Button>
          </div>
        </aside>

        {isMobile && openDayKey && (
          <Drawer
            open
            swipeDirection="down"
            showSwipeHandle
            onOpenChange={(open) => {
              if (!open) setOpenDayKey(null);
              else setAddTaskDialogOpen(false);
            }}
          >
            <DrawerContent className="max-h-[90dvh] w-full">
              {openDay && (
                <>
                  <DrawerHeader>
                    <DrawerTitle>{DAY_FORMAT.format(openDay)}</DrawerTitle>
                    <DrawerDescription>
                      {openDayDone} of {openDayTasks.length}{" "}
                      {openDayTasks.length === 1 ? "task" : "tasks"} done
                    </DrawerDescription>
                  </DrawerHeader>

                  <div className="min-h-0 flex-1 overflow-y-auto">
                    <DayTaskList
                      tasks={openDayTasks}
                      dateStr={openDayKey}
                      isComplete={isComplete}
                      savingTaskId={savingTaskId}
                      onToggle={(task, d) => void toggleTask(task, d)}
                    />
                  </div>

                  <div className="shrink-0 border-t border-border/70 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                    <Button
                      type="button"
                      className="min-h-11 w-full gap-1.5"
                      onClick={openAddTaskDialog}
                    >
                      <Plus className="size-4" />
                      Add task for this day
                    </Button>
                  </div>
                </>
              )}
            </DrawerContent>
          </Drawer>
        )}
      </div>
    </section>
  );
}