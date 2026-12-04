'use client'

import { useMemo } from 'react'
import { useCalendarStore } from '@/lib/store'
import { addDays, endOfWeek, startOfWeek } from '@/lib/dates'
import { expandItems } from '@/lib/rrule'
import { TimeGrid } from './TimeGrid'

export function WeekView() {
  const { date, firstDayOfWeek, items, openQuickCreate } = useCalendarStore()

  const { start, end, days } = useMemo(() => {
    const weekStartsOn = Math.min(6, Math.max(0, firstDayOfWeek)) as
      | 0
      | 1
      | 2
      | 3
      | 4
      | 5
      | 6
    const start = startOfWeek(date, { weekStartsOn })
    const end = endOfWeek(date, { weekStartsOn })
    const days = Array.from({ length: 7 }, (_, index) =>
      addDays(start, index)
    )
    return { start, end, days }
  }, [date, firstDayOfWeek])

  const occurrences = useMemo(
    () => expandItems(items, start, end),
    [items, start, end]
  )

  return (
    <TimeGrid
      days={days}
      items={occurrences}
      onRangeSelect={(rangeStart, rangeEnd) =>
        openQuickCreate(rangeStart, rangeStart, rangeEnd)
      }
    />
  )
}
