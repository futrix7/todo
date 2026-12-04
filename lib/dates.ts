import {
  addDays,
  addMonths,
  addMinutes,
  differenceInCalendarDays,
  differenceInCalendarMonths,
  differenceInCalendarWeeks,
  differenceInCalendarYears,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  formatISO,
  getDate,
  getDay,
  getMonth,
  isSameDay,
  isSameMonth,
  isToday,
  isWithinInterval,
  isAfter,
  isBefore,
  lastDayOfMonth,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns'

export {
  addDays,
  addMonths,
  addMinutes,
  differenceInCalendarDays,
  differenceInCalendarMonths,
  differenceInCalendarWeeks,
  differenceInCalendarYears,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  formatISO,
  getDate,
  getDay,
  getMonth,
  isSameDay,
  isSameMonth,
  isToday,
  isWithinInterval,
  isAfter,
  isBefore,
  lastDayOfMonth,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subMonths,
}

export const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']
export const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]
export const MONTH_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

export function monthLabel(d: Date) {
  return `${MONTH_LONG[d.getMonth()]} ${d.getFullYear()}`
}

export function monthShort(d: Date) {
  return MONTH_SHORT[d.getMonth()]
}

export function dayKey(d: Date) {
  return format(startOfDay(d), 'yyyy-MM-dd')
}

export function isSameDate(a: Date | string, b: Date | string) {
  const aa = typeof a === 'string' ? parseISO(a) : a
  const bb = typeof b === 'string' ? parseISO(b) : b
  return isSameDay(aa, bb)
}

export function isTodayDate(d: Date) {
  return isToday(d)
}

/** All calendar cells for the month view grid containing `date`. */
export function monthGridDays(date: Date, firstDayOfWeek = 0): Date[] {
  const weekStartsOn = Math.min(6, Math.max(0, Math.trunc(firstDayOfWeek))) as 0 | 1 | 2 | 3 | 4 | 5 | 6
  const start = startOfWeek(startOfMonth(date), { weekStartsOn })
  const end = endOfWeek(endOfMonth(date), { weekStartsOn })
  return eachDayOfInterval({ start, end })
}

export function weeksInMonth(date: Date, firstDayOfWeek = 0): Date[][] {
  const days = monthGridDays(date, firstDayOfWeek)
  const weeks: Date[][] = []
  for (let i = 0; i < days.length; i += 7) {
    weeks.push(days.slice(i, i + 7))
  }
  return weeks
}

export function addMonthsSafe(date: Date, offset: number) {
  return offset > 0 ? addMonths(date, offset) : subMonths(date, -offset)
}

export function formatDay(d: Date) {
  return format(d, 'd')
}

export function formatMonthDay(d: Date) {
  return `${MONTH_SHORT[d.getMonth()]} ${d.getDate()}`
}

export function parseDay(iso: string) {
  return startOfDay(parseISO(iso))
}

export function inRange(d: Date, from: Date, to: Date) {
  return isWithinInterval(d, { start: from, end: to })
}

export function withinMonth(d: Date, month: Date) {
  return isSameMonth(d, month)
}

export function startOfHour(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours())
}

export function minutesOfDay(d: Date) {
  return d.getHours() * 60 + d.getMinutes()
}

export function formatTime(d: Date) {
  return format(d, 'h:mm a').replace(/^0/, '')
}

export function formatShortTime(d: Date) {
  return format(d, 'ha').replace(/^0/, '')
}

export function isWeekend(day: number) {
  return day === 0 || day === 6
}
