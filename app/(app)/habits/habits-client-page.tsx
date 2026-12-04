"use client";

import * as React from "react";
import {
  Activity,
  Archive,
  ArchiveRestore,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Clock3,
  Flame,
  Info,
  Minus,
  Monitor,
  Pencil,
  Plus,
} from "lucide-react";
import { toast } from "sonner";

import { isHabitScheduledOn as isScheduledOn } from "@/lib/habit-analytics";
import type {
  Habit,
  HabitColor,
  HabitLog,
  HabitLogStatus,
} from "@/lib/habits";
import { dateKey } from "@/lib/date-utils";
import { useAuth } from "@/lib/auth";
import {
  useLocalStorageState,
  useMounted,
  useTodayKey,
} from "@/lib/use-local-storage";
import {
  isMissingHabitDataSchemaError,
  loadHabitLogs,
  loadHabits,
  removeHabitLog,
  saveHabit as persistHabit,
  saveHabitLog,
  setHabitArchived,
} from "@/lib/supabase/habit-data";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { useSupabaseDataStatus } from "@/components/supabase-data-provider";
import { HabitEditorDialog, type HabitFormValues } from "@/components/habit-editor-dialog";
import { HabitIcon } from "@/components/habit-icon";
import { PageLoadingSkeleton } from "@/components/page-loading-skeleton";
import { useIsMobile } from "@/hooks/use-mobile";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Progress } from "@/components/ui/progress";

type HabitGroup = "Morning" | "Afternoon" | "Evening" | "Anytime";
type HabitFilter = "all" | "remaining" | "at-risk";

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const COLOR_STYLES: Record<
  HabitColor,
  { icon: string; progress: string }
> = {
  gray: {
    icon: "border-slate-400/40 bg-slate-400/15 text-slate-600 dark:text-slate-300",
    progress: "bg-slate-500",
  },
  teal: {
    icon: "border-teal-500/30 bg-teal-500/10 text-teal-700 dark:text-teal-300",
    progress: "bg-teal-500",
  },
  blue: {
    icon: "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300",
    progress: "bg-blue-500",
  },
  violet: {
    icon: "border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300",
    progress: "bg-violet-500",
  },
  amber: {
    icon: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
    progress: "bg-amber-500",
  },
  rose: {
    icon: "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300",
    progress: "bg-rose-500",
  },
};

function localDate(key: string) {
  return new Date(`${key}T12:00:00`);
}

function formatHabitStartTime(time: string) {
  const [hours, minutes] = time.slice(0, 5).split(":").map(Number);
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return time;
  }
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  return date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

function datesForPeriod(today: string, count: number, futureDays = 0) {
  if (!today) return [];
  const current = localDate(today);
  return Array.from({ length: count + futureDays }, (_, index) => {
    const date = new Date(current);
    date.setDate(current.getDate() - (count - index - 1));
    return dateKey(date);
  });
}

function datesForMonth(month: string) {
  if (!month) return [];
  const [year, monthNumber] = month.split("-").map(Number);
  const count = new Date(year, monthNumber, 0).getDate();
  return Array.from({ length: count }, (_, index) =>
    dateKey(new Date(year, monthNumber - 1, index + 1, 12))
  );
}

function shiftMonth(month: string, amount: number) {
  const [year, monthNumber] = month.split("-").map(Number);
  const shifted = new Date(year, monthNumber - 1 + amount, 1, 12);
  return `${shifted.getFullYear()}-${String(shifted.getMonth() + 1).padStart(2, "0")}`;
}

function scheduleLabel(habit: Habit) {
  if (habit.frequency === "daily") return "Every day";
  if (habit.frequency === "weekdays") return "Weekdays";
  if (habit.frequency === "monthly") return "Monthly";
  return habit.scheduleDays.map((day) => DAY_NAMES[day]).join(" · ");
}

function dateRangeLabel(habit: Habit) {
  const options: Intl.DateTimeFormatOptions = {
    month: "short",
    day: "numeric",
  };
  const start = localDate(habit.startedOn).toLocaleDateString(undefined, options);
  const end = habit.endedOn
    ? localDate(habit.endedOn).toLocaleDateString(undefined, {
        ...options,
        year:
          habit.startedOn.slice(0, 4) === habit.endedOn.slice(0, 4)
            ? undefined
            : "numeric",
      })
    : "Ongoing";
  return `${start} – ${end}`;
}

function habitCardKey(habit: Habit, log?: HabitLog) {
  return `${habit.id}-${log?.completedOn ?? ""}-${log?.value ?? ""}-${log?.status ?? ""}`;
}

function habitGroup(habit: Habit): HabitGroup {
  if (!habit.startTime) return "Anytime";
  const hour = Number(habit.startTime.split(":")[0]);
  if (hour < 12) return "Morning";
  if (hour < 17) return "Afternoon";
  return "Evening";
}

function streakFor(habit: Habit, logs: HabitLog[], today: string) {
  if (!today || habit.startedOn > today) return { current: 0, longest: 0 };
  const loggedDates = new Set(
    logs
      .filter(
        (log) =>
          log.habitId === habit.id &&
          (log.status === "completed" || log.status === "skipped")
      )
      .map((log) => log.completedOn)
  );
  const date = localDate(habit.startedOn);
  const end = localDate(
    habit.endedOn && habit.endedOn < today ? habit.endedOn : today
  );
  let current = 0;
  let longest = 0;
  let run = 0;

  while (date <= end) {
    const key = dateKey(date);
    if (isScheduledOn(habit, key)) {
      if (loggedDates.has(key)) {
        run++;
        longest = Math.max(longest, run);
      } else if (key !== today) {
        run = 0;
      }
      if (key < today) current = run;
    }
    date.setDate(date.getDate() + 1);
  }
  if (habit.endedOn && habit.endedOn < today) current = 0;
  else if (loggedDates.has(today) && isScheduledOn(habit, today)) current = run;
  return { current, longest };
}

function HabitCard({
  habit,
  log,
  streak,
  saving,
  archived = false,
  compact = false,
  onComplete,
  onProgress,
  onSkip,
  onEdit,
  onArchive,
}: {
  habit: Habit;
  log?: HabitLog;
  streak: number;
  saving: boolean;
  archived?: boolean;
  compact?: boolean;
  onComplete: () => void;
  onProgress: (value: number) => void;
  onSkip: () => void;
  onEdit: () => void;
  onArchive: () => void;
}) {
  const [measureValue, setMeasureValue] = React.useState(
    log?.value ? String(log.value) : ""
  );
  const color = COLOR_STYLES[habit.color];
  const value = log?.status === "skipped" ? 0 : log?.value ?? 0;
  const complete = log?.status === "completed";
  const skipped = log?.status === "skipped";
  const percentage = Math.min(100, (value / habit.targetValue) * 100);
  const isQuantified = habit.type === "count" || habit.type === "measure";

  function handleMeasureSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = Number(measureValue);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error("Enter a value greater than zero.");
      return;
    }
    onProgress(amount);
  }

  if (compact) {
    return (
      <article
        className={`rounded-none px-2 py-2.5 shadow-sm transition-colors md:px-4 md:py-2.5 md:shadow-none ${
          archived
            ? "bg-muted/30"
            : complete
              ? "bg-primary/[0.06] md:bg-primary/[0.035]"
              : skipped
                ? "bg-muted/60 md:bg-muted/35"
                : "bg-card/80 hover:bg-muted/30 md:bg-transparent md:hover:bg-muted/20"
        }`}
      >
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span
              className={`flex size-8 shrink-0 items-center justify-center rounded-lg border md:size-9 ${color.icon}`}
              aria-hidden="true"
            >
              <HabitIcon value={habit.emoji || "sparkles"} className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-center gap-1.5">
                <h3
                  title={habit.name}
                  className="min-w-0 flex-1 truncate font-heading text-sm font-semibold tracking-tight"
                >
                  {habit.name}
                </h3>
              </div>
              <p className="flex min-w-0 items-center gap-1 text-[11px] text-muted-foreground">
                <span className="shrink-0 capitalize">{habit.category}</span>
                {" · "}
                <span className="min-w-0 truncate">
                  {scheduleLabel(habit)}
                  {habit.startTime ? ` · ${habit.startTime}` : ""}
                  {streak > 0 ? ` · ${streak}d streak` : ""}
                </span>
                {habit.type !== "yes_no" && (
                  <Badge
                    variant="secondary"
                    className="h-4 shrink-0 px-1 text-[9px] capitalize"
                  >
                    {habit.type.replace("_", " ")}
                  </Badge>
                )}
              </p>
            </div>
          </div>

          {!archived && (
            <div className="flex w-full min-w-0 flex-wrap items-center gap-1.5 md:w-auto md:shrink-0 md:justify-end">
            {habit.type === "count" && (
              <>
                <span className="shrink-0 text-[11px] font-medium tabular-nums text-muted-foreground">
                  {value}/{habit.targetValue}
                  {habit.unit ? ` ${habit.unit}` : ""}
                </span>
                <Progress
                  value={percentage}
                  aria-label={`${habit.name} progress`}
                  className="min-w-8 flex-1 gap-0 md:w-12 md:flex-none"
                  indicatorClassName={color.progress}
                />
                {!complete && (
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="size-10 rounded-lg md:size-8"
                    aria-label={`Add one to ${habit.name}`}
                    title="Add one"
                    disabled={saving}
                    onClick={() => onProgress(Math.min(habit.targetValue, value + 1))}
                  >
                    <Plus />
                  </Button>
                )}
                {value > 0 && (
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="size-10 rounded-lg md:size-8"
                    aria-label={`Remove one from ${habit.name}`}
                    title="Remove one"
                    disabled={saving}
                    onClick={() => onProgress(Math.max(0, value - 1))}
                  >
                    <Minus />
                  </Button>
                )}
              </>
            )}
            {habit.type === "measure" && (
              <form
                className="flex min-w-0 flex-1 items-center gap-1.5 sm:flex-none"
                onSubmit={handleMeasureSubmit}
              >
                <Input
                  type="number"
                  min="0.1"
                  step="any"
                  aria-label={`${habit.name} progress`}
                  className="h-10 min-w-0 w-20 flex-1 rounded-lg bg-muted/40 px-2 text-base sm:flex-none md:h-8 md:text-sm"
                  placeholder={habit.unit || "Value"}
                  value={measureValue}
                  onChange={(event) => setMeasureValue(event.target.value)}
                  disabled={saving}
                />
                <Button
                  type="submit"
                  size="sm"
                  className="h-10 rounded-lg px-3 text-xs md:h-8 md:px-2.5"
                  disabled={saving}
                >
                  <Check />
                  Save
                </Button>
              </form>
            )}
            {(habit.type === "yes_no" || habit.type === "quit") && (
              <Button
                type="button"
                size="sm"
                variant={complete ? "secondary" : "outline"}
                className="h-10 min-w-0 flex-1 justify-center rounded-lg px-3 text-xs md:h-8 md:flex-none"
                disabled={saving || skipped}
                aria-pressed={complete}
                onClick={onComplete}
              >
                {complete ? <Check /> : <CircleCheck />}
                <span className="sm:hidden">
                  {complete
                    ? habit.type === "quit"
                      ? "On track"
                      : "Done"
                    : habit.type === "quit"
                      ? "Track"
                      : "Done"}
                </span>
                <span className="hidden sm:inline">
                  {complete
                    ? habit.type === "quit"
                      ? "On track"
                      : "Done"
                    : habit.type === "quit"
                      ? "Stay on track"
                      : "Complete"}
                </span>
              </Button>
            )}
            {complete && habit.type === "count" && (
              <Badge
                variant="secondary"
                className="h-7 shrink-0 px-2 text-xs"
              >
                <Check />
                Complete
              </Badge>
            )}
            {skipped ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-10 shrink-0 rounded-lg px-3 text-xs md:h-8 md:px-2.5"
                disabled={saving}
                onClick={onSkip}
              >
                Undo skip
              </Button>
            ) : !complete ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-10 shrink-0 rounded-lg px-3 text-xs text-muted-foreground md:h-8 md:px-2.5"
                disabled={saving}
                aria-label="Skip today"
                onClick={onSkip}
              >
                <CalendarDays />
                <span className="sm:hidden">Skip</span>
                <span className="hidden sm:inline">Skip today</span>
              </Button>
            ) : null}
            {saving && (
              <span className="text-[11px] text-muted-foreground" role="status">
                Saving…
              </span>
            )}
            </div>
          )}

          <div className="ml-auto flex shrink-0 items-center gap-0.5">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-10 md:size-8"
              aria-label={`Edit ${habit.name}`}
              title="Edit habit"
              onClick={onEdit}
            >
              <Pencil />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-10 md:size-8"
              aria-label={
                archived
                  ? `Restore ${habit.name}`
                  : `Archive ${habit.name}`
              }
              title={archived ? "Restore habit" : "Archive habit"}
              disabled={saving}
              onClick={onArchive}
            >
              {archived ? <ArchiveRestore /> : <Archive />}
            </Button>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article
      className={`border-b border-border/70 px-2 py-3 transition-colors last:border-b-0 sm:px-4 sm:py-4 ${
        archived
          ? "bg-muted/30"
          : complete
            ? "bg-primary/[0.035]"
            : skipped
              ? "bg-muted/35"
              : "hover:bg-muted/20"
      }`}
    >
      <div className="flex items-start gap-2 sm:gap-4">
        <span
          className={`flex size-9 shrink-0 items-center justify-center rounded-md border sm:size-10 ${color.icon}`}
          aria-hidden="true"
        >
          <HabitIcon value={habit.emoji || "sparkles"} className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="font-heading text-sm font-semibold leading-tight tracking-tight break-words">
              {habit.name}
            </h3>
            {habit.type !== "yes_no" && (
              <Badge variant="secondary" className="h-5 text-[11px] capitalize">
                {habit.type.replace("_", " ")}
              </Badge>
            )}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            <span className="capitalize">{habit.category}</span>
            {" · "}
            {scheduleLabel(habit)}
          </p>
          {habit.notes && (
            <p className="mt-1.5 line-clamp-2 text-xs text-muted-foreground sm:text-sm">
              {habit.notes}
            </p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground sm:mt-2.5 sm:gap-x-4 sm:gap-y-1.5 sm:text-xs">
            {habit.startTime && (
              <span className="inline-flex items-center gap-1.5">
                <Clock3 className="size-3.5" />
                {habit.startTime}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="size-3.5" />
              {dateRangeLabel(habit)}
            </span>
            {streak > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <Flame className="size-3.5 text-primary" />
                {streak} day streak
              </span>
            )}
            {skipped && (
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <CalendarDays className="size-3.5" />
                Skipped today
              </span>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="size-8 sm:size-9"
            aria-label={`Edit ${habit.name}`}
            title="Edit habit"
            onClick={onEdit}
          >
            <Pencil />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="size-8 sm:size-9"
            aria-label={archived ? `Restore ${habit.name}` : `Archive ${habit.name}`}
            title={archived ? "Restore habit" : "Archive habit"}
            disabled={saving}
            onClick={onArchive}
          >
            {archived ? <ArchiveRestore /> : <Archive />}
          </Button>
        </div>
      </div>

      {isQuantified && (
        <div className="mt-3 space-y-2 sm:mt-5 sm:space-y-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium sm:text-sm">
              {habit.type === "count" ? "Today’s count" : "Today’s progress"}
            </span>
            <span className="text-xs font-semibold tabular-nums sm:text-sm">
              {value} / {habit.targetValue}
              {habit.unit ? ` ${habit.unit}` : ""}
            </span>
          </div>
          <Progress
            value={percentage}
            aria-label={`${habit.name} progress`}
            className="w-full gap-0"
            indicatorClassName={color.progress}
          />
        </div>
      )}

      {!archived && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3 sm:mt-5 sm:gap-3 sm:pt-4">
          <div className="flex flex-wrap items-center gap-2">
            {habit.type === "count" && (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-9 min-w-24 rounded-md bg-muted/40 px-3 sm:h-12 sm:min-w-32 sm:px-4"
                  disabled={saving || complete}
                  onClick={() => onProgress(Math.min(habit.targetValue, value + 1))}
                >
                  {complete ? <Check /> : <Plus />}
                  {complete ? "Target reached" : "Add 1"}
                </Button>
                {value > 0 && (
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="size-9 rounded-md bg-muted/40 sm:size-12"
                    aria-label={`Remove one from ${habit.name}`}
                    disabled={saving}
                    onClick={() => onProgress(Math.max(0, value - 1))}
                  >
                    <Minus />
                  </Button>
                )}
              </>
            )}
            {habit.type === "measure" && (
              <form
                className="flex flex-wrap items-center gap-2"
                onSubmit={handleMeasureSubmit}
              >
                <Input
                  type="number"
                  min="0.1"
                  step="any"
                  aria-label={`${habit.name} progress`}
                  className="h-9 w-24 rounded-md bg-muted/40 px-3 sm:h-12 sm:w-28 sm:px-4"
                  placeholder={habit.unit || "Value"}
                  value={measureValue}
                  onChange={(event) => setMeasureValue(event.target.value)}
                  disabled={saving}
                />
                <Button type="submit" size="sm" className="h-9 rounded-md px-3 sm:h-12 sm:px-5 sm:text-sm" disabled={saving}>
                  <Check />
                  Save progress
                </Button>
              </form>
            )}
            {(habit.type === "yes_no" || habit.type === "quit") && (
              <Button
                type="button"
                size="sm"
                variant={complete ? "secondary" : "outline"}
                className={`h-9 rounded-md px-3 sm:h-12 sm:px-5 ${
                  complete
                    ? "bg-muted text-foreground"
                    : "bg-muted/40"
                }`}
                disabled={saving || skipped}
                aria-pressed={complete}
                onClick={onComplete}
              >
                {complete ? <Check /> : <CircleCheck />}
                {complete
                  ? habit.type === "quit"
                    ? "Stayed on track"
                    : "Completed"
                  : habit.type === "quit"
                    ? "Stayed on track"
                    : "Mark complete"}
              </Button>
            )}
            {complete && habit.type === "count" && (
              <Badge variant="secondary" className="h-8 px-3 text-xs">
                <Check />
                Complete
              </Badge>
            )}
            {skipped && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-9 rounded-md bg-muted/40 px-3 sm:h-12 sm:px-5"
                disabled={saving}
                onClick={onSkip}
              >
                Undo skip
              </Button>
            )}
          </div>
          {!complete && !skipped && (
            <Button
              type="button"
              size="default"
              variant="ghost"
              className="h-10 rounded-md px-4 text-muted-foreground"
              disabled={saving}
              onClick={onSkip}
            >
              <CalendarDays />
              Skip today
            </Button>
          )}
          {saving && (
            <span className="text-xs text-muted-foreground" role="status">
              Saving…
            </span>
          )}
        </div>
      )}
    </article>
  );
}

function HabitMonthGrid({
  habits,
  dates,
  today,
  monthLabel,
  canGoPrevious,
  canGoNext,
  onPreviousMonth,
  onNextMonth,
  onRecentPeriod,
  showRecentPeriod,
  onNewHabit,
  logs,
  savingIds,
  onToggle,
  onLogValue,
  onEdit,
}: {
  habits: Habit[];
  dates: string[];
  today: string;
  monthLabel: string;
  canGoPrevious: boolean;
  canGoNext: boolean;
  onPreviousMonth: () => void;
  onNextMonth: () => void;
  onRecentPeriod: () => void;
  showRecentPeriod: boolean;
  onNewHabit: () => void;
  logs: HabitLog[];
  savingIds: Set<string>;
  onToggle: (habit: Habit, date: string, log?: HabitLog) => void;
  onLogValue: (
    habit: Habit,
    date: string,
    value: number,
    status: HabitLogStatus | null
  ) => void;
  onEdit: (habit: Habit) => void;
}) {
  const [editingValue, setEditingValue] = React.useState<{
    habit: Habit;
    date: string;
    value: string;
  } | null>(null);
  const [timeBlockedCell, setTimeBlockedCell] = React.useState<string | null>(
    null
  );
  const [currentTime, setCurrentTime] = React.useState<string | null>(null);
  const [mobileWindow, setMobileWindow] = React.useState<{
    range: string;
    start: number;
  } | null>(null);
  const scrollContainerRef = React.useRef<HTMLDivElement>(null);
  const isMobile = useIsMobile();
  React.useEffect(() => {
    const updateCurrentTime = () => {
      const now = new Date();
      setCurrentTime(
        `${String(now.getHours()).padStart(2, "0")}:${String(
          now.getMinutes()
        ).padStart(2, "0")}`
      );
    };
    updateCurrentTime();
    const intervalId = window.setInterval(updateCurrentTime, 30_000);
    return () => window.clearInterval(intervalId);
  }, []);
  React.useEffect(() => {
    if (isMobile) return;
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollLeft =
        scrollContainerRef.current.scrollWidth;
    }
  }, [dates, isMobile]);
  const logsByDate = React.useMemo(
    () => new Map(logs.map((log) => [`${log.habitId}:${log.completedOn}`, log])),
    [logs]
  );
  const editingValueLog = editingValue
    ? logsByDate.get(`${editingValue.habit.id}:${editingValue.date}`)
    : undefined;
  const editingValueSaving = editingValue
    ? savingIds.has(editingValue.habit.id)
    : false;
  const columns = dates.length
    ? `minmax(18rem, 22rem) repeat(${dates.length}, 2.75rem)`
    : "minmax(18rem, 22rem)";
  const dateRangeKey = `${dates[0] ?? ""}:${dates[dates.length - 1] ?? ""}`;
  const todayIndex = dates.indexOf(today);
  const mobileDaysVisible = 7;
  const initialMobileStartIndex = Math.max(
    0,
    todayIndex >= 0 ? todayIndex - 1 : dates.length - mobileDaysVisible
  );
  const maxMobileStartIndex = Math.max(0, dates.length - mobileDaysVisible);
  const mobileStartIndex = Math.min(
    mobileWindow?.range === dateRangeKey
      ? mobileWindow.start
      : initialMobileStartIndex,
    maxMobileStartIndex
  );
  const mobileDates = dates.slice(
    mobileStartIndex,
    mobileStartIndex + mobileDaysVisible
  );
  const mobileRangeLabel =
    mobileDates.length > 0
      ? `${localDate(mobileDates[0]).toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
        })} - ${localDate(mobileDates[mobileDates.length - 1]).toLocaleDateString(
          undefined,
          { month: "short", day: "numeric" }
        )}`
      : "";

  function setMobileStartIndex(start: number) {
    setMobileWindow({
      range: dateRangeKey,
      start: Math.max(0, Math.min(maxMobileStartIndex, start)),
    });
  }

  function renderMobileDay(habit: Habit, date: string) {
    const log = logsByDate.get(`${habit.id}:${date}`);
    const scheduled = isScheduledOn(habit, date);
    const future = date > today;
    const completed = log?.status === "completed";
    const skipped = log?.status === "skipped";
    const inProgress = log?.status === "in_progress";
    const isToday = date === today;
    const quantified = habit.type === "count" || habit.type === "measure";
    const startTime = habit.startTime?.slice(0, 5);
    const timeBlocked =
      isToday &&
      !completed &&
      !skipped &&
      !inProgress &&
      Boolean(startTime && currentTime && currentTime < startTime);
    const labelDate = localDate(date).toLocaleDateString(undefined, {
      weekday: "long",
      month: "long",
      day: "numeric",
    });
    const labelStatus = completed
      ? quantified
        ? `completed: ${log.value}${habit.unit ? ` ${habit.unit}` : ""}`
        : "completed"
      : skipped
        ? "skipped"
        : inProgress
          ? `in progress: ${log.value}${habit.unit ? ` ${habit.unit}` : ""}`
          : "not completed";
    const actionLabel = quantified
      ? `activate to ${log ? "edit" : "add"} ${
          habit.type === "count" ? "count" : "value"
        }`
      : completed
        ? "activate to undo completion"
        : "activate to mark completed";
    const todayRing = isToday
      ? "ring-2 ring-primary ring-offset-1 ring-offset-background"
      : "";

    if (!scheduled) {
      return (
        <span
          className="flex size-10 items-center justify-center"
          title={`${labelDate}: not scheduled`}
          role="img"
          aria-label={`${labelDate}: not scheduled`}
        >
          <span className="size-1 rounded-full bg-muted-foreground/30" />
        </span>
      );
    }

    if (timeBlocked && startTime) {
      return (
        <Popover>
          <PopoverTrigger
            type="button"
            className={`flex size-10 items-center justify-center rounded-md border border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300 ${todayRing}`}
            aria-label={`${habit.name}, ${labelDate}: time blocked until ${formatHabitStartTime(startTime)}`}
            title={`Available at ${formatHabitStartTime(startTime)}`}
          >
            <Clock3 className="size-4" />
          </PopoverTrigger>
          <PopoverContent side="top" className="w-60 gap-2">
            <PopoverTitle className="flex items-center gap-2">
              <Clock3 className="size-4 text-amber-600 dark:text-amber-400" />
              Time blocked
            </PopoverTitle>
            <PopoverDescription>
              {habit.name} is available today at{" "}
              <span className="font-medium text-foreground">
                {formatHabitStartTime(startTime)}
              </span>
              .
            </PopoverDescription>
          </PopoverContent>
        </Popover>
      );
    }

    return (
      <button
        type="button"
        className={`flex size-10 items-center justify-center rounded-md border text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed ${
          completed
            ? `${COLOR_STYLES[habit.color].progress} border-transparent text-primary-foreground`
            : skipped
              ? "border-border bg-muted text-muted-foreground"
              : inProgress
                ? "border-primary/50 bg-primary/10 text-primary"
                : "border-border bg-background text-muted-foreground hover:bg-muted"
        } ${todayRing} ${future ? "opacity-45" : ""}`}
        disabled={future || savingIds.has(habit.id)}
        aria-label={`${habit.name}, ${labelDate}: ${labelStatus}; ${actionLabel}${future ? ", upcoming" : ""}`}
        aria-pressed={quantified ? undefined : completed}
        title={`${labelDate}: ${labelStatus}`}
        onClick={() => {
          if (quantified) {
            setEditingValue({
              habit,
              date,
              value:
                log && log.status !== "skipped" ? String(log.value) : "",
            });
          } else {
            onToggle(habit, date, log);
          }
        }}
      >
        {completed ? (
          quantified ? (
            log.value
          ) : (
            <Check className="size-4" />
          )
        ) : skipped ? (
          <Minus className="size-4" />
        ) : inProgress ? (
          log.value
        ) : quantified ? (
          <Plus className="size-3.5" />
        ) : null}
      </button>
    );
  }

  return (
    <section
      aria-label="Habit log"
      className="overflow-hidden border-y border-border/80 bg-background"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-3 py-2 sm:px-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground sm:size-9 sm:rounded-lg">
            <CalendarDays className="size-5" />
          </span>
          <div className="min-w-0">
            <h1 className="truncate font-heading text-base font-semibold leading-tight sm:text-xl">
              Habits
            </h1>
            <p className="truncate text-[10px] text-muted-foreground sm:text-xs">
              {monthLabel}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          <div className="flex items-center gap-1">
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="size-10 rounded-md sm:size-8"
              aria-label="Previous month"
              title="Previous month"
              disabled={!canGoPrevious}
              onClick={onPreviousMonth}
            >
              <ChevronLeft />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="size-10 rounded-md sm:size-8"
              aria-label="Next month"
              title="Next month"
              disabled={!canGoNext}
              onClick={onNextMonth}
            >
              <ChevronRight />
            </Button>
            {showRecentPeriod && (
              <Button
                type="button"
                variant="ghost"
                className="h-10 rounded-md px-2 sm:h-8 sm:px-2.5 sm:text-xs"
                onClick={onRecentPeriod}
              >
                Recent + next 5
              </Button>
            )}
          </div>
          <Popover>
            <PopoverTrigger
              type="button"
              aria-label="Show habit calendar legend"
              title="Habit calendar legend"
              className="flex size-10 items-center justify-center rounded-md border border-border/70 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:size-8"
            >
              <Info className="size-4" />
            </PopoverTrigger>
            <PopoverContent align="end" className="w-72 gap-2.5">
              <PopoverTitle>Calendar legend</PopoverTitle>
              <PopoverDescription>
                Symbols and colors used in your habit tracker.
              </PopoverDescription>
              <div className="grid gap-2 pt-1 text-xs">
                <span className="inline-flex items-center gap-2">
                  <span className="flex size-5 items-center justify-center rounded-md bg-primary text-primary-foreground">
                    <Check className="size-3" />
                  </span>
                  Completed
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="flex size-5 items-center justify-center rounded-md border border-primary/50 bg-primary/10 text-[9px] font-bold tabular-nums text-primary">
                    1
                  </span>
                  In progress
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="flex size-5 items-center justify-center rounded-md border border-border bg-muted text-muted-foreground">
                    <Minus className="size-3" />
                  </span>
                  Skipped
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="flex size-5 items-center justify-center rounded-md border-2 border-primary bg-background" />
                  Today
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="flex size-5 items-center justify-center rounded-md border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300">
                    <Clock3 className="size-3.5" />
                  </span>
                  Time blocked
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="size-1.5 rounded-full bg-muted-foreground/40" />
                  Not scheduled
                </span>
              </div>
            </PopoverContent>
          </Popover>
          <Button
            type="button"
            size="sm"
            className="h-10 rounded-md px-2.5 text-xs sm:h-8 sm:px-3 sm:text-sm"
            onClick={onNewHabit}
          >
            <Plus />
            New habit
          </Button>
        </div>
      </div>

      <div className="space-y-2 px-2.5 py-3 md:hidden">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-semibold">History</p>
            <p className="text-[10px] text-muted-foreground">
              {mobileRangeLabel}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="size-10 rounded-md"
              aria-label="Previous 7 days"
              disabled={mobileStartIndex === 0}
              onClick={() =>
                setMobileStartIndex(mobileStartIndex - mobileDaysVisible)
              }
            >
              <ChevronLeft />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="size-10 rounded-md"
              aria-label="Next 7 days"
              disabled={mobileStartIndex + mobileDaysVisible >= dates.length}
              onClick={() =>
                setMobileStartIndex(mobileStartIndex + mobileDaysVisible)
              }
            >
              <ChevronRight />
            </Button>
          </div>
        </div>

        {habits.length ? (
          habits.map((habit) => (
            <article
              key={habit.id}
              className="border-b border-border/60 py-2.5 last:border-b-0"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className={`flex size-8 shrink-0 items-center justify-center rounded-md border ${COLOR_STYLES[habit.color].icon}`}
                  aria-hidden="true"
                >
                  <HabitIcon
                    value={habit.emoji || "sparkles"}
                    className="size-4"
                  />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold">
                    {habit.name}
                  </p>
                  <p className="truncate text-[10px] text-muted-foreground">
                    {scheduleLabel(habit)}
                    {habit.type === "count" || habit.type === "measure"
                      ? ` · ${habit.targetValue} ${habit.unit}`.trim()
                      : ""}
                  </p>
                </div>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-10 shrink-0"
                  aria-label={`Edit ${habit.name}`}
                  title={`Edit ${habit.name}`}
                  onClick={() => onEdit(habit)}
                >
                  <Pencil />
                </Button>
              </div>
              <div className="mt-2 grid grid-cols-7 gap-0.5">
                {mobileDates.map((date) => {
                  const dateObject = localDate(date);
                  return (
                    <div
                      key={date}
                      role="group"
                      className={`flex min-w-0 flex-col items-center gap-1 ${
                        date === today ? "text-primary" : ""
                      }`}
                      aria-label={dateObject.toLocaleDateString(undefined, {
                        weekday: "long",
                        month: "long",
                        day: "numeric",
                      })}
                    >
                      <span className="text-[10px] font-medium text-muted-foreground">
                        {DAY_NAMES[dateObject.getDay()]}
                      </span>
                      <span className="text-[10px] font-semibold tabular-nums">
                        {dateObject.getDate()}
                      </span>
                      {renderMobileDay(habit, date)}
                    </div>
                  );
                })}
              </div>
            </article>
          ))
        ) : (
          <p className="py-4 text-center text-xs text-muted-foreground">
            No habits in this period.
          </p>
        )}
      </div>

      <div
        ref={scrollContainerRef}
        className="hidden overflow-x-auto overscroll-x-contain md:block"
      >
        <div className="min-w-max">
          <div
            className="grid h-14 border-b bg-muted/35 text-center"
            style={{ gridTemplateColumns: columns }}
          >
            <div className="sticky left-0 z-20 flex items-center gap-3 border-r bg-muted/80 px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground backdrop-blur">
              <CalendarDays className="size-4" />
              Habit
            </div>
            {dates.map((date) => {
              const dateObject = localDate(date);
              const isToday = date === today;
              return (
                <div
                  key={date}
                  className={`flex h-14 flex-col items-center justify-center gap-1 border-r border-border/50 ${
                    isToday ? "bg-primary/10 text-primary" : ""
                  }`}
                  aria-label={dateObject.toLocaleDateString(undefined, {
                    weekday: "long",
                    month: "long",
                    day: "numeric",
                  })}
                  title={dateObject.toLocaleDateString(undefined, {
                    weekday: "long",
                    month: "long",
                    day: "numeric",
                  })}
                >
                  <span className="text-[10px] font-medium text-muted-foreground">
                    {DAY_NAMES[dateObject.getDay()]}
                  </span>
                  <span className="text-xs font-semibold tabular-nums">
                    {dateObject.getDate()}
                  </span>
                </div>
              );
            })}
          </div>

          {habits.length ? (
            habits.map((habit) => {
              const color = COLOR_STYLES[habit.color];
              const rowLogs = dates.map((date) =>
                logsByDate.get(`${habit.id}:${date}`)
              );

              return (
                <div
                  key={habit.id}
                  className="grid border-b last:border-b-0 hover:bg-muted/15"
                  style={{ gridTemplateColumns: columns }}
                >
                  <div className="sticky left-0 z-10 flex min-w-0 items-center gap-2 border-r bg-background px-3 py-3 sm:gap-3 sm:px-4">
                    <span
                      className={`flex size-9 shrink-0 items-center justify-center rounded-xl border ${color.icon}`}
                      aria-hidden="true"
                    >
                      <HabitIcon value={habit.emoji || "sparkles"} className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold" title={habit.name}>
                        {habit.name}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {scheduleLabel(habit)}
                        {habit.type === "count" || habit.type === "measure"
                          ? ` · ${habit.targetValue} ${habit.unit}`.trim()
                          : ""}
                      </p>
                      <p className="mt-0.5 truncate text-[10px] text-muted-foreground">
                        {dateRangeLabel(habit)}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="size-8 shrink-0"
                      aria-label={`Edit ${habit.name}`}
                      title={`Edit ${habit.name}`}
                      onClick={() => onEdit(habit)}
                    >
                      <Pencil />
                    </Button>
                  </div>

                  {dates.map((date, index) => {
                    const log = rowLogs[index];
                    const scheduled = isScheduledOn(habit, date);
                    const future = date > today;
                    const completed = log?.status === "completed";
                    const skipped = log?.status === "skipped";
                    const inProgress = log?.status === "in_progress";
                    const isToday = date === today;
                    const startTime = habit.startTime?.slice(0, 5);
                    const timeBlocked =
                      isToday &&
                      !completed &&
                      !skipped &&
                      !inProgress &&
                      Boolean(
                        startTime && currentTime && currentTime < startTime
                      );
                    const disabled =
                      !scheduled || future || savingIds.has(habit.id);
                    const blockedCellKey = `${habit.id}:${date}`;
                    const formattedStartTime = startTime
                      ? formatHabitStartTime(startTime)
                      : "";
                    const labelDate = localDate(date).toLocaleDateString(undefined, {
                      weekday: "long",
                      month: "long",
                      day: "numeric",
                    });
                    const labelStatus = completed
                      ? habit.type === "count" || habit.type === "measure"
                        ? `completed: ${log.value}${habit.unit ? ` ${habit.unit}` : ""}`
                        : "completed"
                      : skipped
                        ? "skipped"
                        : inProgress
                          ? `in progress: ${log.value}${habit.unit ? ` ${habit.unit}` : ""}`
                          : "not completed";
                    const isQuantified =
                      habit.type === "count" || habit.type === "measure";
                    const actionLabel = isQuantified
                      ? `activate to ${log ? "edit" : "add"} ${
                          habit.type === "count" ? "count" : "value"
                        }`
                      : completed
                        ? "activate to undo completion"
                        : "activate to mark completed";

                    return (
                      <div
                        key={date}
                        className={`flex min-h-14 items-center justify-center border-r border-border/40 ${
                          date === today ? "bg-primary/[0.04]" : ""
                        }`}
                      >
                        {scheduled ? (
                          timeBlocked ? (
                            <Popover
                              open={timeBlockedCell === blockedCellKey}
                              onOpenChange={(open) =>
                                setTimeBlockedCell((current) =>
                                  open
                                    ? blockedCellKey
                                    : current === blockedCellKey
                                      ? null
                                      : current
                                )
                              }
                            >
                              <PopoverTrigger
                                type="button"
                                className={`flex size-9 items-center justify-center rounded-md border border-amber-500/50 bg-amber-500/10 text-amber-700 transition-colors hover:bg-amber-500/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 dark:text-amber-300 ${
                                  isToday
                                    ? "ring-2 ring-primary ring-offset-1 ring-offset-background"
                                    : ""
                                }`}
                                aria-label={`${habit.name}, ${labelDate}: time blocked until ${formattedStartTime}`}
                                title={`Available at ${formattedStartTime}`}
                              >
                                <Clock3 className="size-5" />
                              </PopoverTrigger>
                              <PopoverContent
                                side="top"
                                className="w-60 gap-2"
                              >
                                <PopoverTitle className="flex items-center gap-2">
                                  <Clock3 className="size-4 text-amber-600 dark:text-amber-400" />
                                  Time blocked
                                </PopoverTitle>
                                <PopoverDescription>
                                  {habit.name} is available today at{" "}
                                  <span className="font-medium text-foreground">
                                    {formattedStartTime}
                                  </span>
                                  .
                                </PopoverDescription>
                              </PopoverContent>
                            </Popover>
                          ) : (
                            <button
                              type="button"
                              className={`flex size-9 items-center justify-center rounded-md border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed ${
                                isToday
                                  ? "ring-2 ring-primary ring-offset-1 ring-offset-background"
                                  : ""
                              } ${
                                completed
                                  ? `${color.progress} border-transparent text-primary-foreground`
                                  : skipped
                                    ? "border-border bg-muted text-muted-foreground"
                                    : inProgress
                                      ? "border-primary/50 bg-primary/10 text-primary"
                                      : "border-border bg-background text-muted-foreground hover:border-primary/50 hover:bg-primary/5"
                              } ${future ? "opacity-45" : ""}`}
                              disabled={disabled}
                              aria-label={`${habit.name}, ${labelDate}: ${labelStatus}; ${actionLabel}${future ? ", upcoming" : ""}`}
                              aria-pressed={isQuantified ? undefined : completed}
                              title={`${labelDate}: ${labelStatus}`}
                              onClick={() => {
                                if (isQuantified) {
                                  setEditingValue({
                                    habit,
                                    date,
                                    value:
                                      log && log.status !== "skipped"
                                        ? String(log.value)
                                        : "",
                                  });
                                } else {
                                  onToggle(habit, date, log);
                                }
                              }}
                            >
                              {completed ? (
                                isQuantified ? (
                                  <span className="text-[11px] font-bold tabular-nums">
                                    {log.value}
                                  </span>
                                ) : (
                                  <Check className="size-5" />
                                )
                              ) : skipped ? (
                                <Minus className="size-5" />
                              ) : inProgress ? (
                                <span className="text-[11px] font-bold tabular-nums">
                                  {log.value}
                                </span>
                              ) : isQuantified ? (
                                <Plus className="size-4" />
                              ) : null}
                            </button>
                          )
                        ) : (
                          <span
                            className="flex size-9 items-center justify-center"
                            aria-hidden="true"
                          >
                            <span className="size-1.5 rounded-full bg-muted-foreground/15" />
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })
          ) : (
            <div className="px-6 py-12 text-center">
              <p className="font-medium">Your habit log is ready.</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Add a habit to start filling in your daily progress.
              </p>
            </div>
          )}
        </div>
      </div>
      <div className="hidden flex-wrap items-center justify-between gap-2 border-t bg-muted/25 px-5 py-3 text-xs text-muted-foreground md:flex md:px-6">
        <span>
          Quantified habits show their logged value; select a day to edit it.
          Time-specific habits unlock at their scheduled time. Only scheduled
          days count toward consistency.
        </span>
        <span>Scroll horizontally to see other days.</span>
      </div>
      <Dialog
        open={editingValue !== null}
        onOpenChange={(open) => {
          if (!open) setEditingValue(null);
        }}
      >
        <DialogContent className="w-[calc(100vw-1rem)] max-h-[calc(100dvh-1rem)] max-w-sm gap-0 overflow-y-auto p-4 sm:p-6">
          {editingValue && (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                const amount = Number(editingValue.value);
                if (!editingValue.value.trim() || !Number.isFinite(amount) || amount < 0) {
                  toast.error("Enter a valid value of zero or more.");
                  return;
                }
                if (
                  editingValue.habit.type === "count" &&
                  !Number.isInteger(amount)
                ) {
                  toast.error("Count values must be whole numbers.");
                  return;
                }
                onLogValue(
                  editingValue.habit,
                  editingValue.date,
                  amount,
                  amount === 0
                    ? null
                    : amount >= editingValue.habit.targetValue
                      ? "completed"
                      : "in_progress"
                );
                setEditingValue(null);
              }}
            >
              <DialogHeader className="mb-3 sm:mb-4">
                <DialogTitle>
                  {editingValue.habit.type === "count"
                    ? "Update count"
                    : "Save progress"}
                </DialogTitle>
                <DialogDescription>
                  {editingValue.habit.name} ·{" "}
                  {localDate(editingValue.date).toLocaleDateString(undefined, {
                    weekday: "long",
                    month: "long",
                    day: "numeric",
                    year: "numeric",
                  })}
                  {" · Target "}
                  {editingValue.habit.targetValue}
                  {editingValue.habit.unit
                    ? ` ${editingValue.habit.unit}`
                    : ""}
                </DialogDescription>
              </DialogHeader>
              <div className="flex flex-col gap-2 pb-4 sm:pb-5">
                <label
                  htmlFor="habit-log-value"
                  className="text-sm font-medium"
                >
                  {editingValue.habit.type === "count"
                    ? "Count"
                    : `Value${editingValue.habit.unit ? ` (${editingValue.habit.unit})` : ""}`}
                </label>
                <Input
                  id="habit-log-value"
                  type="number"
                  min="0"
                  step={editingValue.habit.type === "count" ? "1" : "any"}
                  autoFocus
                  value={editingValue.value}
                  onChange={(event) =>
                    setEditingValue((current) =>
                      current
                        ? { ...current, value: event.target.value }
                        : current
                    )
                  }
                  className="h-11 text-base"
                  disabled={editingValueSaving}
                />
              </div>
              <DialogFooter className="flex-col-reverse border-t pt-3 sm:flex-row sm:pt-4">
                {editingValueLog && (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11 w-full sm:w-auto"
                    disabled={editingValueSaving}
                    onClick={() => {
                      onLogValue(
                        editingValue.habit,
                        editingValue.date,
                        0,
                        null
                      );
                      setEditingValue(null);
                    }}
                  >
                    Clear log
                  </Button>
                )}
                <Button
                  type="submit"
                  className="h-11 w-full sm:w-auto"
                  disabled={editingValueSaving}
                >
                  Save value
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}

export default function HabitsClientPage() {
  const { user } = useAuth();
  const today = useTodayKey();
  const {
    reportError,
    reportConfigurationError,
    schemaUnavailable,
  } = useSupabaseDataStatus();
  const reportHabitError = React.useCallback(
    (error: unknown) => {
      if (isMissingHabitDataSchemaError(error)) {
        toast.error(
          "Habit data is unavailable. Run supabase/schema.sql to create the habit tables."
        );
      } else {
        reportError(error);
      }
    },
    [reportError]
  );
  const [habits, setHabits] = React.useState<Habit[]>([]);
  const [logs, setLogs] = React.useState<HabitLog[]>([]);
  const [loadedUserId, setLoadedUserId] = React.useState<string | null>(null);
  const [filter, setFilter] = React.useState<HabitFilter>("all");
  const [selectedMonth, setSelectedMonth] = React.useState<string | null>(null);
  const [editorOpen, setEditorOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Habit | null>(null);
  const [savingIds, setSavingIds] = React.useState<Set<string>>(new Set());
  const [savingHabit, setSavingHabit] = React.useState(false);
  const isMobile = useIsMobile();
  const mounted = useMounted();
  const [mobileHintDismissed, setMobileHintDismissed] = useLocalStorageState(
    "taskflow:habits-mobile-layout-acknowledged",
    false
  );
  const showMobileHint = mounted && isMobile && !mobileHintDismissed;
  React.useEffect(() => {
    if (!user?.id || !isSupabaseConfigured || schemaUnavailable) return;
    let active = true;
    const userId = user.id;
    Promise.all([loadHabits(userId), loadHabitLogs(userId)])
      .then(([remoteHabits, remoteLogs]) => {
        if (!active) return;
        setHabits(remoteHabits);
        setLogs(remoteLogs);
        setLoadedUserId(userId);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setHabits([]);
        setLogs([]);
        reportHabitError(error);
        setLoadedUserId(userId);
      });

    return () => {
      active = false;
    };
  }, [reportHabitError, schemaUnavailable, user?.id]);

  const activeHabits = React.useMemo(
    () => habits.filter((habit) => !habit.archived),
    [habits]
  );
  const archivedHabits = React.useMemo(
    () => habits.filter((habit) => habit.archived),
    [habits]
  );
  const logsByHabit = React.useMemo(() => {
    const grouped = new Map<string, HabitLog[]>();
    for (const log of logs) {
      const current = grouped.get(log.habitId);
      if (current) current.push(log);
      else grouped.set(log.habitId, [log]);
    }
    return grouped;
  }, [logs]);
  const logByHabitToday = React.useMemo(
    () =>
      new Map(
        logs
          .filter((log) => log.completedOn === today)
          .map((log) => [log.habitId, log])
      ),
    [logs, today]
  );
  const completedLogKeys = React.useMemo(
    () =>
      new Set(
        logs
          .filter((log) => log.status === "completed")
          .map((log) => `${log.habitId}:${log.completedOn}`)
      ),
    [logs]
  );
  const todaysHabits = React.useMemo(
    () =>
      activeHabits.filter((habit) => today && isScheduledOn(habit, today)),
    [activeHabits, today]
  );
  const month = React.useMemo(() => datesForPeriod(today, 30), [today]);
  const currentMonth = today.slice(0, 7);
  const displayMonth = selectedMonth ?? currentMonth;
  const monthDates = React.useMemo(
    () =>
      selectedMonth ? datesForMonth(selectedMonth) : datesForPeriod(today, 30, 5),
    [selectedMonth, today]
  );
  const displayMonthLabel = selectedMonth
    ? localDate(`${displayMonth}-01`).toLocaleDateString(undefined, {
        month: "long",
        year: "numeric",
      })
    : "Last 30 + next 5";
  const todayCount = todaysHabits.filter(
    (habit) => logByHabitToday.get(habit.id)?.status === "completed"
  ).length;
  const strength = React.useMemo(() => {
    let scheduledCount = 0;
    let completeCount = 0;
    for (const habit of activeHabits) {
      for (const date of month) {
        if (!isScheduledOn(habit, date)) continue;
        scheduledCount++;
        if (completedLogKeys.has(`${habit.id}:${date}`)) {
          completeCount++;
        }
      }
    }
    return {
      scheduledCount,
      completeCount,
      percent: scheduledCount
        ? Math.round((completeCount / scheduledCount) * 100)
        : 0,
    };
  }, [activeHabits, month, completedLogKeys]);

  const streaksByHabit = React.useMemo(
    () =>
      new Map(
        activeHabits.map((habit) => [
          habit.id,
          streakFor(habit, logsByHabit.get(habit.id) ?? [], today),
        ])
      ),
    [activeHabits, logsByHabit, today]
  );
  const bestStreak = React.useMemo(
    () =>
      [...streaksByHabit.values()].reduce(
        (best, streak) => Math.max(best, streak.longest),
        0
      ),
    [streaksByHabit]
  );

  const filteredHabits = React.useMemo(
    () =>
      todaysHabits.filter((habit) => {
        const log = logByHabitToday.get(habit.id);
        const currentStreak = streaksByHabit.get(habit.id)?.current ?? 0;
        const isCompleted =
          log?.status === "completed" &&
          ((habit.type !== "count" && habit.type !== "measure") ||
            log.value >= habit.targetValue);
        if (filter === "remaining") {
          return !isCompleted && log?.status !== "skipped";
        }
        if (filter === "at-risk") {
          return !isCompleted && log?.status !== "skipped" && currentStreak > 0;
        }
        return true;
      }),
    [todaysHabits, logByHabitToday, streaksByHabit, filter]
  );
  const groupedHabits = React.useMemo(() => {
    const groups: { name: HabitGroup; habits: Habit[] }[] = [];
    for (const name of ["Morning", "Afternoon", "Evening", "Anytime"] as const) {
      const groupHabits = filteredHabits.filter(
        (habit) => habitGroup(habit) === name
      );
      if (groupHabits.length) groups.push({ name, habits: groupHabits });
    }
    return groups;
  }, [filteredHabits]);

  async function writeLog(
    habit: Habit,
    completedOn: string,
    value: number,
    status: HabitLogStatus | null
  ) {
    if (!user?.id) return;
    if (!today || !completedOn) {
      toast.error("Today's date is not available yet. Please try again.");
      return;
    }
    if (completedOn > today) {
      toast.error("Future days cannot be logged yet.");
      return;
    }
    if (!isSupabaseConfigured) {
      reportConfigurationError();
      return;
    }
    if (savingIds.has(habit.id)) return;
    setSavingIds((current) => new Set(current).add(habit.id));
    try {
      if (status) {
        await saveHabitLog(user.id, habit.id, completedOn, value, status);
        setLogs((current) => [
          ...current.filter(
            (log) => !(log.habitId === habit.id && log.completedOn === completedOn)
          ),
          {
            habitId: habit.id,
            completedOn,
            value,
            status,
            loggedAt: new Date().toISOString(),
          },
        ]);
        if (status === "completed") {
          if (typeof navigator !== "undefined" && "vibrate" in navigator) {
            navigator.vibrate(12);
          }
          toast.success(
            completedOn === today
              ? "Habit saved for today."
              : `Habit saved for ${localDate(completedOn).toLocaleDateString(undefined, {
                  month: "short",
                  day: "numeric",
                })}.`
          );
        }
      } else {
        await removeHabitLog(user.id, habit.id, completedOn);
        setLogs((current) =>
          current.filter(
            (log) => !(log.habitId === habit.id && log.completedOn === completedOn)
          )
        );
      }
    } catch (error) {
      reportHabitError(error);
    } finally {
      setSavingIds((current) => {
        const next = new Set(current);
        next.delete(habit.id);
        return next;
      });
    }
  }

  async function saveHabit(values: HabitFormValues) {
    if (!user?.id || !today || savingHabit) return;
    if (!isSupabaseConfigured) {
      reportConfigurationError();
      return;
    }
    const habit: Habit = {
      id: editing?.id ?? crypto.randomUUID(),
      name: values.name.trim(),
      emoji: values.emoji,
      notes: values.notes?.trim() || "",
      category: values.category,
      type: values.type,
      frequency: values.frequency,
      scheduleDays:
        values.frequency === "custom" ? values.scheduleDays : [],
      startedOn: values.startedOn,
      endedOn: values.endedOn || null,
      startTime: values.startTime || null,
      targetValue: values.type === "yes_no" || values.type === "quit"
        ? 1
        : values.targetValue,
      unit: values.type === "count" || values.type === "measure"
        ? values.unit.trim()
        : "",
      color: values.color,
      archived: editing?.archived ?? false,
      createdAt: editing?.createdAt ?? new Date().toISOString(),
    };

    setSavingHabit(true);
    try {
      await persistHabit(user.id, habit);
      setHabits((current) =>
        editing
          ? current.map((item) => (item.id === habit.id ? habit : item))
          : [...current, habit]
      );
      setEditorOpen(false);
      setEditing(null);
      toast.success(editing ? "Habit updated." : "Habit created.");
    } catch (error) {
      reportHabitError(error);
    } finally {
      setSavingHabit(false);
    }
  }

  async function toggleArchive(habit: Habit) {
    if (!user?.id) return;
    if (!isSupabaseConfigured) {
      reportConfigurationError();
      return;
    }
    setSavingIds((current) => new Set(current).add(habit.id));
    try {
      await setHabitArchived(user.id, habit.id, !habit.archived);
      setHabits((current) =>
        current.map((item) =>
          item.id === habit.id ? { ...item, archived: !item.archived } : item
        )
      );
      toast.success(habit.archived ? "Habit restored." : "Habit archived.");
    } catch (error) {
      reportHabitError(error);
    } finally {
      setSavingIds((current) => {
        const next = new Set(current);
        next.delete(habit.id);
        return next;
      });
    }
  }

  function openEditor(habit?: Habit) {
    setEditing(habit ?? null);
    setEditorOpen(true);
  }

  if (
    user?.id &&
    isSupabaseConfigured &&
    loadedUserId !== user.id &&
    !schemaUnavailable
  ) {
    return <PageLoadingSkeleton label="Loading your habits" variant="habits" />;
  }

  const todayPercent = todaysHabits.length
    ? Math.round((todayCount / todaysHabits.length) * 100)
    : 0;

  return (
    <div className="-mx-3 -my-4 flex min-h-dvh w-[calc(100%+1.5rem)] min-w-0 flex-col bg-background sm:-mx-4 sm:-my-6 sm:w-[calc(100%+2rem)] md:-mx-6 md:-my-8 md:w-[calc(100%+3rem)] lg:-mx-8 lg:-my-6 lg:w-[calc(100%+4rem)]">
      <HabitMonthGrid
        key={selectedMonth ?? "recent"}
        habits={activeHabits}
        dates={monthDates}
        today={today}
        monthLabel={displayMonthLabel}
        canGoPrevious={Boolean(displayMonth)}
        canGoNext={Boolean(selectedMonth && displayMonth < currentMonth)}
        onPreviousMonth={() =>
          setSelectedMonth(shiftMonth(displayMonth, -1))
        }
        onNextMonth={() => {
          const nextMonth = shiftMonth(displayMonth, 1);
          setSelectedMonth(nextMonth < currentMonth ? nextMonth : null);
        }}
        onRecentPeriod={() => setSelectedMonth(null)}
        showRecentPeriod={Boolean(selectedMonth)}
        onNewHabit={() => openEditor()}
        logs={logs}
        savingIds={savingIds}
        onToggle={(habit, date, log) => {
          const status = log?.status === "completed" ? null : "completed";
          void writeLog(habit, date, 1, status);
        }}
        onLogValue={(habit, date, value, status) => {
          void writeLog(habit, date, value, status);
        }}
        onEdit={openEditor}
      />

      <section
        aria-label="Habit summary"
        className="grid grid-cols-3 border-b bg-background"
      >
        <div className="min-w-0 border-r px-2 py-2 sm:px-4 sm:py-3 md:px-6 lg:px-8">
          <div className="flex items-start justify-between gap-1.5">
            <div>
              <p className="truncate text-[10px] text-muted-foreground sm:text-sm">Today</p>
              <p className="mt-0.5 font-heading text-base font-semibold tabular-nums sm:mt-1 sm:text-xl">
                {todayCount}
                <span className="ml-1 text-[10px] font-medium text-muted-foreground sm:text-sm">
                  / {todaysHabits.length}
                </span>
              </p>
            </div>
            <span className="pt-0.5 text-[10px] font-medium tabular-nums text-muted-foreground sm:text-xs">
              {todayPercent}%
            </span>
          </div>
          <Progress
            value={todayPercent}
            aria-label={`Today's completion ${todayPercent} percent`}
            className="mt-2 w-full gap-0 sm:mt-2.5"
          />
        </div>
        <div className="min-w-0 border-r px-2 py-2 sm:px-4 sm:py-3 md:px-6 lg:px-8">
          <p className="truncate text-[10px] text-muted-foreground sm:text-sm">30-day consistency</p>
          <p className="mt-0.5 font-heading text-base font-semibold tabular-nums sm:mt-1 sm:text-xl">
            {strength.percent}%
          </p>
          <p className="mt-0.5 truncate text-[10px] text-muted-foreground sm:text-xs">
            {strength.completeCount} of {strength.scheduledCount} scheduled check-ins
          </p>
        </div>
        <div className="min-w-0 px-2 py-2 sm:px-4 sm:py-3 md:px-6 lg:px-8">
          <p className="truncate text-[10px] text-muted-foreground sm:text-sm">Best streak</p>
          <p className="mt-0.5 font-heading text-base font-semibold tabular-nums sm:mt-1 sm:text-xl">
            {bestStreak}
            <span className="ml-1 text-[10px] font-medium text-muted-foreground sm:text-sm">
              days
            </span>
          </p>
          <p className="mt-0.5 hidden truncate text-[10px] text-muted-foreground sm:block sm:text-xs">
            Skipped days keep your streak.
          </p>
        </div>
      </section>

      <div
        className={`grid min-w-0 items-start gap-0 ${
          archivedHabits.length
            ? "xl:grid-cols-[minmax(0,1.65fr)_minmax(18rem,0.8fr)]"
            : ""
        }`}
      >
      <section
        aria-labelledby="todays-habits-heading"
      className="min-w-0 overflow-hidden bg-muted/15"
      >
      <div className="flex flex-col gap-2 bg-muted/35 px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-4 sm:py-3">
          <div>
            <h2
              id="todays-habits-heading"
              className="font-heading text-sm font-semibold sm:text-lg"
            >
              Today&apos;s routine
            </h2>
            <p className="mt-0.5 text-[11px] text-muted-foreground sm:text-xs">
              {todaysHabits.length} scheduled{" "}
              {todaysHabits.length === 1 ? "habit" : "habits"}
            </p>
          </div>
          <div
            className="grid w-full grid-cols-3 gap-1 sm:w-[15rem] sm:gap-2"
            role="tablist"
            aria-label="Filter habits"
          >
            {[
              { value: "all", label: "All" },
              { value: "remaining", label: "Remaining" },
              { value: "at-risk", label: "At risk" },
            ].map((option) => (
              <Button
                key={option.value}
                type="button"
                role="tab"
                aria-selected={filter === option.value}
                variant={filter === option.value ? "secondary" : "outline"}
                className={`h-10 w-full rounded-lg px-2 text-[11px] sm:h-8 sm:px-3 sm:text-xs ${
                  filter === option.value
                    ? "bg-muted text-foreground"
                    : "bg-background"
                }`}
                onClick={() => setFilter(option.value as HabitFilter)}
              >
                {option.label}
              </Button>
            ))}
          </div>
        </div>

        {groupedHabits.length ? (
          <div className="divide-y">
            {groupedHabits.map((group) => (
              <details key={group.name} open className="group">
                <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 text-[13px] font-semibold md:px-4 md:py-3 md:text-sm">
                  <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
                  {group.name}
                  <span className="ml-auto text-[11px] font-medium text-muted-foreground md:text-xs">
                    {group.habits.length}{" "}
                    {group.habits.length === 1 ? "habit" : "habits"}
                  </span>
                </summary>
                <div className="divide-y">
                  {group.habits.map((habit) => (
                    <HabitCard
                      key={habitCardKey(habit, logByHabitToday.get(habit.id))}
                      habit={habit}
                      log={logByHabitToday.get(habit.id)}
                      streak={streaksByHabit.get(habit.id)?.current ?? 0}
                      saving={savingIds.has(habit.id)}
                      compact
                      onComplete={() => {
                        const log = logByHabitToday.get(habit.id);
                        void writeLog(
                          habit,
                          today,
                          1,
                          log?.status === "completed" ? null : "completed"
                        );
                      }}
                      onProgress={(value) => {
                        const status: HabitLogStatus =
                          value >= habit.targetValue ? "completed" : "in_progress";
                        void writeLog(habit, today, value, status);
                      }}
                      onSkip={() => {
                        const log = logByHabitToday.get(habit.id);
                        void writeLog(
                          habit,
                          today,
                          0,
                          log?.status === "skipped" ? null : "skipped"
                        );
                      }}
                      onEdit={() => openEditor(habit)}
                      onArchive={() => void toggleArchive(habit)}
                    />
                  ))}
                </div>
              </details>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
            <span className="flex size-10 items-center justify-center bg-muted text-muted-foreground">
              <Activity className="size-5" />
            </span>
            <p className="text-sm font-semibold">
              {todaysHabits.length
                ? filter === "at-risk"
                  ? "You’re keeping up with your streaks."
                  : "Your routine is clear for today."
                : activeHabits.length
                  ? "Nothing scheduled for today."
                  : "Start with a habit that matters to you."}
            </p>
            <p className="max-w-md text-xs leading-relaxed text-muted-foreground">
              {activeHabits.length
                ? "Take the day at your own pace. Your other scheduled habits will appear here."
                : "Create a recurring routine, set a gentle target, and track it here—not in your tasks."}
            </p>
            {!activeHabits.length && (
              <Button
                type="button"
                size="sm"
                className="mt-1 rounded-md px-4"
                onClick={() => openEditor()}
              >
                <Plus />
                Create your first habit
              </Button>
            )}
          </div>
        )}
      </section>

      {archivedHabits.length > 0 && (
        <section
          aria-labelledby="archived-habits-heading"
          className="min-w-0 overflow-hidden bg-muted/15"
        >
          <div className="flex min-h-[3.75rem] items-center justify-between gap-2 bg-muted/35 px-3 py-3 sm:px-4">
            <div className="flex min-w-0 items-center gap-2">
              <Archive className="size-4 shrink-0 text-muted-foreground" />
              <h2
                id="archived-habits-heading"
                className="truncate text-sm font-semibold"
              >
                Archived habits
              </h2>
            </div>
            <Badge variant="secondary" className="min-w-6 justify-center rounded-md px-1.5">
              {archivedHabits.length}
            </Badge>
          </div>
          <div className="divide-y">
            {archivedHabits.map((habit) => (
              <HabitCard
                key={habitCardKey(habit, logByHabitToday.get(habit.id))}
                habit={habit}
                log={logByHabitToday.get(habit.id)}
                streak={streakFor(habit, logsByHabit.get(habit.id) ?? [], today).current}
                saving={savingIds.has(habit.id)}
                archived
                compact
                onComplete={() => {}}
                onProgress={() => {}}
                onSkip={() => {}}
                onEdit={() => openEditor(habit)}
                onArchive={() => void toggleArchive(habit)}
              />
            ))}
          </div>
        </section>
      )}
      </div>

      <Dialog
        open={showMobileHint}
        onOpenChange={(open) => {
          if (!open) setMobileHintDismissed(true);
        }}
      >
        <DialogContent className="w-[calc(100vw-1rem)] max-w-sm gap-4 p-4 sm:p-6">
          <DialogHeader className="gap-2">
            <span className="flex size-9 items-center justify-center rounded-md bg-primary/10 text-primary">
              <Monitor className="size-4" />
            </span>
            <DialogTitle className="text-base sm:text-lg">
              Full tracker view
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed sm:text-sm">
              The full monthly grid is easier to view on a PC. You can continue
              here with the compact mobile layout.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              size="sm"
              className="w-full sm:w-auto"
              onClick={() => setMobileHintDismissed(true)}
            >
              I&apos;ll use the mobile layout
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <HabitEditorDialog
        open={editorOpen}
        onOpenChange={(open) => {
          setEditorOpen(open);
          if (!open) setEditing(null);
        }}
        habit={editing}
        today={today}
        saving={savingHabit}
        onSave={(form) => void saveHabit(form)}
      />
    </div>
  );
}
