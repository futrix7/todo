import { dayKey, parseISO } from './dates'
import type { Item, RepeatRule } from './storage'
import type { SimpleTask, Task } from './types'

const PRIORITY_COLORS: Record<Task['priority'], string> = {
  low: '#0ea5e9',
  medium: '#eab308',
  high: '#ef4444',
}

function repeatRule(task: Task): RepeatRule | undefined {
  if (task.repeat === 'none') return undefined
  if (task.repeat === 'weekdays') {
    return { freq: 'weekly', weekDays: [1, 2, 3, 4, 5] }
  }
  return { freq: task.repeat, interval: 1 }
}

export function taskToCalendarItem(task: Task): Item {
  const date = task.dueDate ?? task.createdAt
  const start = task.startTime
    ? new Date(`${date}T${task.startTime}:00`).toISOString()
    : date
  return {
    id: task.id,
    title: task.title,
    start,
    allDay: !task.startTime,
    done: task.completed,
    color: PRIORITY_COLORS[task.priority],
    calendarId: task.groupId ?? 'personal',
    repeat: repeatRule(task),
    description: task.notes,
    taskData: task,
  }
}

export function simpleTaskToCalendarItem(simpleTask: SimpleTask): Item {
  const task: Task = {
    id: simpleTask.id,
    title: simpleTask.title,
    notes: simpleTask.notes,
    completed: simpleTask.completed,
    priority: simpleTask.priority,
    category: simpleTask.category,
    dueDate: simpleTask.dueDate,
    startTime: simpleTask.startTime,
    endTime: simpleTask.endTime,
    duration: simpleTask.duration,
    repeat: simpleTask.repeat,
    reminder: simpleTask.reminder,
    streakEnabled: simpleTask.streakEnabled,
    addToCalendar: simpleTask.addToCalendar === true,
    currentStreak: 0,
    longestStreak: 0,
    createdAt: dayKey(parseISO(simpleTask.createdAt)),
  }
  return {
    ...taskToCalendarItem(task),
    id: `simple:${simpleTask.id}`,
    simpleTaskData: simpleTask,
  }
}

export function simpleTaskFromTask(
  task: Task,
  existing: SimpleTask
): SimpleTask {
  return {
    id: existing.id,
    title: task.title,
    completed: existing.repeat === 'none' ? task.completed : existing.completed,
    priority: task.priority,
    notes: task.notes,
    category: task.category,
    dueDate: task.dueDate,
    startTime: task.startTime,
    endTime: task.endTime,
    duration: task.duration,
    repeat: task.repeat,
    reminder: task.reminder,
    streakEnabled: task.streakEnabled,
    addToCalendar: task.addToCalendar ?? existing.addToCalendar ?? false,
    createdAt: existing.createdAt,
    updatedAt: new Date().toISOString(),
  }
}

export function taskFromCalendarItem(item: Item): Task | null {
  if (!item.taskData) return null
  const date = dayKey(parseISO(item.start))
  const time = item.allDay ? undefined : parseISO(item.start).toTimeString().slice(0, 5)
  const originalDate = item.taskData.dueDate ?? item.taskData.createdAt
  const startTime = time === item.taskData.startTime ? item.taskData.startTime : time
  return {
    ...item.taskData,
    id: item.simpleTaskData?.id ?? item.id,
    title: item.title,
    notes: item.description,
    dueDate: date === originalDate ? item.taskData.dueDate : date,
    startTime,
    completed:
      item.taskData.repeat === 'none' ? Boolean(item.done) : false,
    lastCompletedOn:
      item.taskData.repeat !== 'none'
        ? item.taskData.lastCompletedOn
        : item.done
          ? date
          : item.taskData.lastCompletedOn === date
            ? undefined
            : item.taskData.lastCompletedOn,
  }
}
