import { getSupabase } from "@/lib/supabase/client";
import type {
  Priority,
  Repeat,
  SimpleTask,
  TaskCompletion,
} from "@/lib/types";

type SimpleTaskRow = {
  id: string;
  title: string;
  completed: boolean;
  priority: Priority;
  notes: string | null;
  category: string;
  due_date: string | null;
  start_time: string | null;
  end_time: string | null;
  duration: number | null;
  repeat: Repeat;
  reminder: boolean;
  streak_enabled: boolean;
  add_to_calendar: boolean;
  created_at: string;
  updated_at: string;
};

type SimpleTaskCompletionRow = {
  task_id: string;
  completed_on: string;
  completed_at: string;
};

function requireSupabase() {
  const supabase = getSupabase();
  if (!supabase) {
    throw new Error(
      "Supabase is not configured. Add its URL and anon key to .env.local."
    );
  }
  return supabase;
}

function isSimpleTaskRow(value: unknown): value is SimpleTaskRow {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<SimpleTaskRow>;
  const validPriority =
    row.priority === "low" ||
    row.priority === "medium" ||
    row.priority === "high";
  const validRepeat =
    row.repeat === "none" ||
    row.repeat === "daily" ||
    row.repeat === "weekdays" ||
    row.repeat === "weekly" ||
    row.repeat === "monthly";
  return (
    typeof row.id === "string" &&
    typeof row.title === "string" &&
    typeof row.completed === "boolean" &&
    validPriority &&
    (row.notes === null || typeof row.notes === "string") &&
    typeof row.category === "string" &&
    (row.due_date === null || typeof row.due_date === "string") &&
    (row.start_time === null || typeof row.start_time === "string") &&
    (row.end_time === null || typeof row.end_time === "string") &&
    (row.duration === null ||
      (typeof row.duration === "number" &&
        Number.isFinite(row.duration) &&
        row.duration > 0)) &&
    validRepeat &&
    typeof row.reminder === "boolean" &&
    typeof row.streak_enabled === "boolean" &&
    typeof row.add_to_calendar === "boolean" &&
    typeof row.created_at === "string" &&
    typeof row.updated_at === "string"
  );
}

function toSimpleTask(row: SimpleTaskRow): SimpleTask {
  return {
    id: row.id,
    title: row.title,
    completed: row.completed,
    priority: row.priority,
    notes: row.notes ?? undefined,
    category: row.category,
    dueDate: row.due_date ?? undefined,
    startTime: row.start_time?.slice(0, 5),
    endTime: row.end_time?.slice(0, 5),
    duration: row.duration ?? undefined,
    repeat: row.repeat,
    reminder: row.reminder,
    streakEnabled: row.streak_enabled,
    addToCalendar: row.add_to_calendar,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function loadSimpleTasks(userId: string): Promise<SimpleTask[]> {
  const { data, error } = await requireSupabase()
    .from("simple_tasks")
    .select(
      "id,title,completed,priority,notes,category,due_date,start_time,end_time,duration,repeat,reminder,streak_enabled,add_to_calendar,created_at,updated_at"
    )
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  if (!Array.isArray(data) || !data.every(isSimpleTaskRow)) {
    throw new Error("Supabase returned a simple task with an invalid format.");
  }
  return data.map(toSimpleTask);
}

export async function saveSimpleTask(
  userId: string,
  task: SimpleTask
): Promise<void> {
  const { error } = await requireSupabase()
    .from("simple_tasks")
    .upsert(
      {
        user_id: userId,
        id: task.id,
        title: task.title.trim(),
        completed: task.completed,
        priority: task.priority,
        notes: task.notes?.trim() || null,
        category: task.category,
        due_date: task.dueDate || null,
        start_time: task.startTime || null,
        end_time: task.endTime || null,
        duration: task.duration ?? null,
        repeat: task.repeat,
        reminder: task.reminder,
        streak_enabled: task.streakEnabled,
        add_to_calendar: task.addToCalendar === true,
        created_at: task.createdAt,
        updated_at: task.updatedAt,
      },
      { onConflict: "user_id,id" }
    );
  if (error) throw error;
}

export async function removeSimpleTask(
  userId: string,
  taskId: string
): Promise<void> {
  const { error } = await requireSupabase()
    .from("simple_tasks")
    .delete()
    .eq("user_id", userId)
    .eq("id", taskId);
  if (error) throw error;
}

export async function loadSimpleTaskCompletions(
  userId: string
): Promise<TaskCompletion[]> {
  const { data, error } = await requireSupabase()
    .from("simple_task_completions")
    .select("task_id,completed_on,completed_at")
    .eq("user_id", userId)
    .order("completed_on", { ascending: true });
  if (error) throw error;
  if (
    !Array.isArray(data) ||
    !data.every(
      (row) =>
        typeof row.task_id === "string" &&
        typeof row.completed_on === "string" &&
        typeof row.completed_at === "string"
    )
  ) {
    throw new Error(
      "Supabase returned a simple task completion with an invalid format."
    );
  }
  return (data as SimpleTaskCompletionRow[]).map((row) => ({
    taskId: row.task_id,
    completedOn: row.completed_on,
    completedAt: row.completed_at,
  }));
}

export async function saveSimpleTaskCompletion(
  userId: string,
  completion: TaskCompletion
): Promise<void> {
  const { error } = await requireSupabase()
    .from("simple_task_completions")
    .upsert(
      {
        user_id: userId,
        task_id: completion.taskId,
        completed_on: completion.completedOn,
        completed_at: completion.completedAt,
      },
      { onConflict: "user_id,task_id,completed_on" }
    );
  if (error) throw error;
}

export async function removeSimpleTaskCompletion(
  userId: string,
  taskId: string,
  completedOn: string
): Promise<void> {
  const { error } = await requireSupabase()
    .from("simple_task_completions")
    .delete()
    .eq("user_id", userId)
    .eq("task_id", taskId)
    .eq("completed_on", completedOn);
  if (error) throw error;
}
