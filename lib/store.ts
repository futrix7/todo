import { addMonths, subMonths } from 'date-fns'
import { create } from 'zustand'
import { repository, type Item } from './storage'
import { expandItems } from './rrule'
import { dayKey, endOfMonth, parseISO, startOfMonth, startOfDay } from './dates'
import {
  simpleTaskFromTask,
  simpleTaskToCalendarItem,
  taskFromCalendarItem,
  taskToCalendarItem,
} from './calendar-tasks'
import {
  loadCompletions,
  loadTasks,
  removeCompletion,
  removeTask,
  saveCompletion,
  saveTask,
} from './supabase/task-data'
import {
  loadSimpleTaskCompletions,
  loadSimpleTasks,
  removeSimpleTaskCompletion,
  removeSimpleTask,
  saveSimpleTaskCompletion,
  saveSimpleTask,
} from './supabase/simple-task-data'
import type { SimpleTask, Task } from './types'

export type View = 'month' | 'week' | 'day' | 'four-days' | 'year' | 'schedule'

interface CalendarState {
  view: View
  date: Date
  selectedDay: Date | null
  today: Date
  density: 'default' | 'compact'
  tasksView: boolean
  firstDayOfWeek: number
  items: Item[]
  completedOccurrenceKeys: string[]
  userId: string | null
  draggedId: string | null
  taskDetailsAnchor: { x: number; y: number; w: number; h: number } | null
  taskDetailsDate: string | null
  navDirection: 1 | -1
  quickCreate: { open: boolean; date: Date | null; start: Date | null; end: Date | null }
  taskDetailsId: string | null
  dayOverflow: { open: boolean; date: Date | null }
  toast: { open: boolean; item: Item | null }
  settingsOpen: boolean
  shortcutsOpen: boolean
  initialized: boolean
  storageError: string | null

  init(userId: string | null): void
  setView(view: View): void
  setDate(date: Date): void
  navigateMonth(offset: number): void
  setSelectedDay(day: Date | null): void
  setDensity(density: 'default' | 'compact'): void
  setTasksView(tasksView: boolean): void
  setFirstDayOfWeek(n: number): void
  addItem(item: Item): void
  updateItem(id: string, patch: Partial<Item>): void
  removeItem(id: string): void
  toggleItem(id: string, completedOn?: string): void
  setTask(task: Task): void
  setSimpleTask(task: SimpleTask): void
  setDraggedId(id: string | null): void
  openQuickCreate(date: Date | null, start?: Date, end?: Date): void
  closeQuickCreate(): void
  openTaskDetails(id: string, anchor?: { x: number; y: number; w: number; h: number }, date?: string): void
  closeTaskDetails(): void
  openDayOverflow(date: Date): void
  closeDayOverflow(): void
  toggleSettings(): void
  setSettingsOpen(open: boolean): void
  toggleShortcuts(): void
  showDeleteToast(item: Item): void
  dismissToast(): void

  itemsForDay(day: Date): Item[]
  occurrencesInMonth(month: Date): { id: string; item: Item; date: string }[]
  itemById(id: string): Item | undefined
  isTaskComplete(id: string, date: string): boolean
}

export const useCalendarStore = create<CalendarState>((set, get) => ({
  view: 'month',
  date: new Date(),
  selectedDay: null,
  today: new Date(),
  density: 'default',
  tasksView: false,
  firstDayOfWeek: 0,
  items: [],
  completedOccurrenceKeys: [],
  userId: null,
  draggedId: null,
  taskDetailsAnchor: null,
  taskDetailsDate: null,
  navDirection: 1,
  quickCreate: { open: false, date: null, start: null, end: null },
  taskDetailsId: null,
  dayOverflow: { open: false, date: null },
  toast: { open: false, item: null },
  settingsOpen: false,
  shortcutsOpen: false,
  initialized: false,
  storageError: null,

  init(userId) {
    if (!userId) {
      set({
        items: [],
        completedOccurrenceKeys: [],
        userId: null,
        initialized: true,
        storageError: 'Sign in to load your calendar from Supabase.',
      })
      return
    }
    if (get().initialized && get().userId === userId) return

    set({ items: [], initialized: false, userId, storageError: null })
    void (async () => {
      try {
        const legacyItems = repository.legacyItems()
        for (const item of legacyItems) {
          const task = legacyTask(item)
          await saveTask(userId, task)
        }
        repository.clearLegacyItems()

        const [tasks, simpleTasks, completions, simpleCompletions] = await Promise.all([
          loadTasks(userId),
          loadSimpleTasks(userId),
          loadCompletions(userId),
          loadSimpleTaskCompletions(userId),
        ])
        if (get().userId !== userId) return
        const taskItems = tasks
          .filter((task) => task.addToCalendar === true)
          .map(taskToCalendarItem)
        const simpleTaskItems = simpleTasks
          .filter((task) => task.addToCalendar === true)
          .map(simpleTaskToCalendarItem)
        const today = startOfDay(new Date())
        set({
          items: [...taskItems, ...simpleTaskItems],
          completedOccurrenceKeys: [...completions, ...simpleCompletions].map(
            (completion) => `${completion.taskId}:${completion.completedOn}`
          ),
          initialized: true,
          selectedDay: today,
          today,
          storageError: null,
        })
      } catch (error) {
        console.error('Unable to load calendar data from Supabase.', error)
        if (get().userId !== userId) return
        set({
          initialized: true,
          storageError:
            'Calendar data could not be loaded from Supabase. Run supabase/schema.sql if the required tables are missing.',
        })
      }
    })()
  },

  setView(view) {
    set({ view })
  },

  setDate(date) {
    set({ date, selectedDay: date })
  },

  navigateMonth(offset) {
    const { date } = get()
    set({ date: offset > 0 ? addMonths(date, offset) : subMonths(date, -offset), navDirection: offset > 0 ? 1 : -1 })
  },

  setSelectedDay(day) {
    set({ selectedDay: day })
  },

  setDensity(density) {
    set({ density })
  },

  setTasksView(tasksView) {
    set({ tasksView })
  },

  setFirstDayOfWeek(n) {
    set({ firstDayOfWeek: n })
  },

  addItem(item) {
    const items = [...get().items, item]
    set({ items })
    void persistItem(item, get().userId)
  },

  updateItem(id, patch) {
    const items = get().items.map((item) => {
      if (item.id !== id) return item
      const updated = { ...item, ...patch }
      const taskData = taskFromCalendarItem(updated)
      if (taskData) {
        updated.taskData = taskData
        if (updated.simpleTaskData) {
          updated.simpleTaskData = simpleTaskFromTask(
            taskData,
            updated.simpleTaskData
          )
        }
      }
      return updated
    })
    set({ items })
    const updated = items.find((item) => item.id === id)
    if (updated) void persistItem(updated, get().userId)
  },

  removeItem(id) {
    const item = get().items.find((i) => i.id === id)
    const items = get().items.filter((i) => i.id !== id)
    set({ items })
    if (item) void removePersistedItem(item, get().userId)
    set({ toast: { open: !!item, item: item ?? null } })
  },

  showDeleteToast(item: Item) {
    set({ toast: { open: true, item } })
  },

  dismissToast() {
    set({ toast: { open: false, item: null } })
  },

  toggleItem(id, date) {
    const item = get().items.find((entry) => entry.id === id)
    if (!item || item.summary) return
    const completedOn =
      item.taskData?.repeat === 'none'
        ? dayKey(parseISO(item.start))
        : date ?? dayKey(parseISO(item.start))
    const taskId = item.taskData?.id ?? id
    const key = `${taskId}:${completedOn}`
    const previousDone = get().isTaskComplete(id, completedOn)
    const done = !previousDone
    const updated = { ...item, done }
    const taskData = taskFromCalendarItem(updated)
    if (taskData) {
      updated.taskData = taskData
      if (updated.simpleTaskData) {
        updated.simpleTaskData = simpleTaskFromTask(
          taskData,
          updated.simpleTaskData
        )
      }
    }
    set({
      items: get().items.map((entry) => (entry.id === id ? updated : entry)),
      completedOccurrenceKeys: done
        ? [...get().completedOccurrenceKeys, key]
        : get().completedOccurrenceKeys.filter((entry) => entry !== key),
    })
    void persistTaskToggle(updated, item, get().userId, completedOn, previousDone)
  },

  setTask(task) {
    set((state) => ({
      items: task.addToCalendar
        ? [
            ...state.items.filter((entry) => entry.id !== task.id),
            taskToCalendarItem(task),
          ]
        : state.items.filter((entry) => entry.id !== task.id),
      storageError: null,
    }))
  },

  setSimpleTask(task) {
    const itemId = `simple:${task.id}`
    set((state) => ({
      items: task.addToCalendar
        ? [
            ...state.items.filter((entry) => entry.id !== itemId),
            simpleTaskToCalendarItem(task),
          ]
        : state.items.filter((entry) => entry.id !== itemId),
      storageError: null,
    }))
  },

  setDraggedId(id) {
    set({ draggedId: id })
  },

  openQuickCreate(date, start, end) {
    set({ quickCreate: { open: true, date, start: start ?? null, end: end ?? null } })
  },

  closeQuickCreate() {
    set({ quickCreate: { open: false, date: null, start: null, end: null } })
  },

  openTaskDetails(id, anchor, date) {
    set({
      taskDetailsId: id,
      taskDetailsAnchor: anchor ?? null,
      taskDetailsDate: date ?? null,
    })
  },

  closeTaskDetails() {
    set({ taskDetailsId: null, taskDetailsDate: null, taskDetailsAnchor: null })
  },

  openDayOverflow(date) {
    set({ dayOverflow: { open: true, date } })
  },

  closeDayOverflow() {
    set({ dayOverflow: { open: false, date: null } })
  },

  toggleSettings() {
    set((s) => ({ settingsOpen: !s.settingsOpen }))
  },

  setSettingsOpen(open) {
    set({ settingsOpen: open })
  },

  toggleShortcuts() {
    set((s) => ({ shortcutsOpen: !s.shortcutsOpen }))
  },

  itemsForDay(day) {
    const { items } = get()
    const key = dayKey(day)
    const d = startOfDay(day)
    return items.filter((i) => {
      if (i.allDay && i.end) {
        return d >= startOfDay(parseISO(i.start)) && d <= startOfDay(parseISO(i.end))
      }
      return dayKey(parseISO(i.start)) === key
    })
  },

  occurrencesInMonth(month) {
    const first = startOfMonth(month)
    const last = endOfMonth(month)
    return expandItems(get().items, first, last)
  },

  itemById(id) {
    return get().items.find((i) => i.id === id)
  },

  isTaskComplete(id, date) {
    const item = get().items.find((entry) => entry.id === id)
    const taskId = item?.taskData?.id ?? id
    if (get().completedOccurrenceKeys.includes(`${taskId}:${date}`)) return true
    return Boolean(
      item?.taskData?.repeat === 'none' &&
        item.taskData.completed &&
        (item.taskData.lastCompletedOn === date ||
          (!item.taskData.lastCompletedOn &&
            (item.taskData.dueDate ?? item.taskData.createdAt) === date))
    )
  },
}))

async function persistItem(item: Item, userId: string | null) {
  try {
    if (!userId) throw new Error('Sign in before saving calendar items.')
    const task = taskFromCalendarItem(item)
    if (!task) throw new Error('Calendar task data is unavailable.')
    if (item.simpleTaskData) {
      await saveSimpleTask(
        userId,
        simpleTaskFromTask(task, item.simpleTaskData)
      )
    } else {
      await saveTask(userId, task)
    }
    useCalendarStore.setState({ storageError: null })
  } catch (error) {
    console.error('Unable to save calendar data to Supabase.', error)
    useCalendarStore.setState({
      storageError: 'Calendar changes could not be saved to Supabase.',
    })
  }
}

async function removePersistedItem(item: Item, userId: string | null) {
  try {
    if (!userId) throw new Error('Sign in before deleting calendar items.')
    if (item.simpleTaskData) {
      await removeSimpleTask(userId, item.simpleTaskData.id)
    } else {
      await removeTask(userId, item.id)
    }
    useCalendarStore.setState({ storageError: null })
  } catch (error) {
    console.error('Unable to delete calendar data from Supabase.', error)
    useCalendarStore.setState((state) => ({
      items: state.items.some((entry) => entry.id === item.id)
        ? state.items
        : [...state.items, item],
      storageError: 'Calendar changes could not be saved to Supabase.',
    }))
  }
}

async function persistTaskToggle(
  item: Item,
  previousItem: Item,
  userId: string | null,
  completedOn: string,
  previousDone: boolean
) {
  const taskId = item.taskData?.id ?? item.id
  try {
    if (!userId) throw new Error('Sign in before updating calendar tasks.')
    const task = taskFromCalendarItem(item)
    if (!task) throw new Error('Calendar task data is unavailable.')
    if (item.simpleTaskData && task.repeat !== 'none') {
      if (item.done) {
        await saveSimpleTaskCompletion(userId, {
          taskId: task.id,
          completedOn,
          completedAt: new Date().toISOString(),
        })
      } else {
        await removeSimpleTaskCompletion(userId, task.id, completedOn)
      }
    } else if (!item.simpleTaskData) {
      if (item.done) {
        await saveCompletion(userId, {
          taskId: task.id,
          completedOn,
          completedAt: new Date().toISOString(),
        })
      } else {
        await removeCompletion(userId, task.id, completedOn)
      }
    }

    if (task.repeat === 'none') {
      if (item.simpleTaskData) {
        await saveSimpleTask(
          userId,
          simpleTaskFromTask(task, item.simpleTaskData)
        )
      } else {
        await saveTask(userId, task)
      }
    }
    useCalendarStore.setState({ storageError: null })
  } catch (error) {
    console.error('Unable to update calendar task completion in Supabase.', error)
    useCalendarStore.setState((state) => ({
      items: state.items.map((entry) =>
        entry.id === previousItem.id ? previousItem : entry
      ),
      completedOccurrenceKeys: previousDone
        ? [...new Set([...state.completedOccurrenceKeys, `${taskId}:${completedOn}`])]
        : state.completedOccurrenceKeys.filter(
            (entry) => entry !== `${taskId}:${completedOn}`
          ),
      storageError: 'Task completion could not be saved to Supabase.',
    }))
  }
}

function legacyTask(item: Item): Task {
  const start = parseISO(item.start)
  const dueDate = dayKey(start)
  const startTime = item.allDay ? undefined : start.toTimeString().slice(0, 5)
  const repeat = item.repeat?.freq
  return {
    id: item.id,
    title: item.title,
    notes: item.description,
    completed: Boolean(item.done),
    priority: 'medium',
    category: '',
    dueDate,
    startTime,
    repeat:
      repeat === 'daily' || repeat === 'weekly' || repeat === 'monthly'
        ? repeat
        : 'none',
    reminder: false,
    streakEnabled: false,
    currentStreak: 0,
    longestStreak: 0,
    createdAt: dueDate,
  }
}
