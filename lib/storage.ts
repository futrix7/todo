import type { SimpleTask, Task } from './types'

export type RepeatRule = {
  freq: 'daily' | 'weekly' | 'monthly' | 'yearly'
  interval?: number
  weekDays?: number[]
  until?: string
}

export type Item = {
  id: string
  title: string
  start: string
  end?: string
  allDay: boolean
  done?: boolean
  color: string
  calendarId: string
  repeat?: RepeatRule
  description?: string
  notifications?: string[]
  summary?: { count: number }
  taskData?: Task
  simpleTaskData?: SimpleTask
}

export type Occurrence = {
  id: string
  item: Item
  date: string
}

const LEGACY_STORAGE_KEY = 'tc:calendar_items_v1'
const DEMO_ITEM_IDS = new Set(
  Array.from({ length: 13 }, (_, index) => `s${index + 1}`)
)

function isLegacyTaskItem(value: unknown): value is Item {
  if (!value || typeof value !== 'object') return false
  const item = value as Partial<Item> & { kind?: unknown }
  return (
    typeof item.id === 'string' &&
    item.kind === 'task' &&
    typeof item.title === 'string' &&
    typeof item.start === 'string' &&
    typeof item.allDay === 'boolean' &&
    typeof item.color === 'string' &&
    typeof item.calendarId === 'string'
  )
}

export class CalendarRepository {
  legacyItems(): Item[] {
    if (typeof window === 'undefined') return []
    try {
      const raw = localStorage.getItem(LEGACY_STORAGE_KEY)
      if (!raw) return []
      const parsed: unknown = JSON.parse(raw)
      if (!Array.isArray(parsed)) {
        throw new Error('Legacy calendar data is not an array.')
      }
      return (parsed as unknown[]).filter(
        (item): item is Item =>
          isLegacyTaskItem(item) && !DEMO_ITEM_IDS.has(item.id)
      )
    } catch (error) {
      console.error('Unable to read legacy calendar data.', error)
      throw error
    }
  }

  clearLegacyItems() {
    if (typeof window === 'undefined') return
    localStorage.removeItem(LEGACY_STORAGE_KEY)
    localStorage.removeItem('tc:calendar_seeded_v1')
  }

}

export const repository = new CalendarRepository()
