'use client'

import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useMemo } from 'react'
import { useCalendarStore } from '@/lib/store'
import { expandItems } from '@/lib/rrule'
import {
  addDays,
  format,
  isTodayDate,
  startOfDay,
} from '@/lib/dates'
import { TimeGrid } from './TimeGrid'

export function DayView() {
  const { date, setDate, items, openQuickCreate } = useCalendarStore()

  const start = startOfDay(date)
  const end = addDays(start, 1)
  const occurrences = useMemo(() => expandItems(items, start, end), [items, start, end])

  const today = new Date()
  const isToday = isTodayDate(date)

  return (
    <div className="flex h-full w-full flex-col">
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-border px-3">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setDate(addDays(date, -1))}
            aria-label="Previous day"
            className="size-9 rounded-md text-foreground hover:bg-muted transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-offset-1"
          >
            <ChevronLeft className="size-5" />
          </button>
          <h2 className="text-[22px] font-normal text-foreground">
            {format(date, 'EEE, MMM d')}
          </h2>
          <button
            onClick={() => setDate(addDays(date, 1))}
            aria-label="Next day"
            className="size-9 rounded-md text-foreground hover:bg-muted transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-offset-1"
          >
            <ChevronRight className="size-5" />
          </button>
          {isToday && (
            <button
              onClick={() => setDate(today)}
              className="text-[12px] text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-offset-1"
            >
              Today
            </button>
          )}
        </div>
      </div>
      <TimeGrid days={[date]} items={occurrences} onRangeSelect={(start, end) => openQuickCreate(start, start, end)} />
    </div>
  )
}
