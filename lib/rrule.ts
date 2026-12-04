import {
  addDays,
  differenceInCalendarDays,
  differenceInCalendarMonths,
  differenceInCalendarWeeks,
  differenceInCalendarYears,
  getDate,
  getDay,
  getMonth,
  isAfter,
  isBefore,
  isSameDay,
  lastDayOfMonth,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from './dates'
import type { Item, Occurrence } from './storage'

function isOccurrence(day: Date, anchor: Date, item: Item) {
  const rule = item.repeat
  if (!rule) return isSameDay(day, anchor)
  const interval = Math.max(1, Math.trunc(rule.interval ?? 1))

  switch (rule.freq) {
    case 'daily':
      return differenceInCalendarDays(day, anchor) % interval === 0
    case 'weekly': {
      const weekDifference = differenceInCalendarWeeks(
        startOfWeek(day),
        startOfWeek(anchor)
      )
      const matchesWeek = weekDifference >= 0 && weekDifference % interval === 0
      const weekdays = rule.weekDays?.length ? rule.weekDays : [getDay(anchor)]
      return matchesWeek && weekdays.includes(getDay(day))
    }
    case 'monthly': {
      const monthDifference = differenceInCalendarMonths(
        startOfMonth(day),
        startOfMonth(anchor)
      )
      const targetDay = Math.min(getDate(anchor), getDate(lastDayOfMonth(day)))
      return monthDifference >= 0 && monthDifference % interval === 0 && getDate(day) === targetDay
    }
    case 'yearly': {
      const yearDifference = differenceInCalendarYears(day, anchor)
      const targetDay =
        getMonth(day) === getMonth(anchor)
          ? Math.min(getDate(anchor), getDate(lastDayOfMonth(day)))
          : getDate(anchor)
      return (
        yearDifference >= 0 &&
        yearDifference % interval === 0 &&
        getMonth(day) === getMonth(anchor) &&
        getDate(day) === targetDay
      )
    }
  }
}

/** Flatten repeating items into one occurrence per day within [from, to]. */
export function expandItems(items: Item[], from: Date, to: Date): Occurrence[] {
  const out: Occurrence[] = []

  for (const item of items) {
    const start = startOfDay(parseISO(item.start))
    const until = item.repeat?.until ? startOfDay(parseISO(item.repeat.until)) : null

    if (item.allDay && !item.repeat) {
      const last = item.end ? startOfDay(parseISO(item.end)) : start
      const rangeStart = isAfter(startOfDay(from), start) ? startOfDay(from) : start
      const rangeEnd = isBefore(startOfDay(to), last) ? startOfDay(to) : last
      for (let cursor = rangeStart; !isAfter(cursor, rangeEnd); cursor = addDays(cursor, 1)) {
        const date = formatDayKey(cursor)
        out.push({ id: `${item.id}#${date}`, item, date })
      }
      continue
    }

    if (item.repeat) {
      const rangeStart = isAfter(startOfDay(from), start) ? startOfDay(from) : start
      const rangeEnd = until && isBefore(until, startOfDay(to)) ? until : startOfDay(to)
      const limit = 366 * 10
      for (let day = rangeStart, count = 0; !isAfter(day, rangeEnd) && count < limit; day = addDays(day, 1), count++) {
        if (isOccurrence(day, start, item)) {
          const date = formatDayKey(day)
          out.push({ id: `${item.id}#${date}`, item, date })
        }
      }
      continue
    }

    if (!isBefore(start, startOfDay(from)) && !isAfter(start, startOfDay(to))) {
      out.push({ id: item.id, item, date: formatDayKey(start) })
    }
  }

  return out
}

function formatDayKey(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}
