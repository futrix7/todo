'use client'

import { useMemo } from 'react'
import { addMonths } from 'date-fns'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useCalendarStore } from '@/lib/store'
import { expandItems } from '@/lib/rrule'
import {
  dayKey,
  format,
  isTodayDate,
  monthGridDays,
  monthLabel,
} from '@/lib/dates'
import { cn } from '@/lib/utils'

const WEEKDAY_INITIALS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

export function YearView() {
  const { date, setDate, setView, items } = useCalendarStore()
  const year = date.getFullYear()

  const occurrences = useMemo(
    () => expandItems(items, new Date(year, 0, 1), new Date(year, 11, 31)),
    [items, year]
  )
  const byDay = useMemo(() => {
    const map = new Map<string, string[]>()
    for (const occurrence of occurrences) {
      const colors = map.get(occurrence.date) ?? []
      colors.push(occurrence.item.color)
      map.set(occurrence.date, colors)
    }
    return map
  }, [occurrences])

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-border px-3">
        <button
          type="button"
          onClick={() => setDate(addMonths(date, -12))}
          aria-label="Previous year"
          className="flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <ChevronLeft className="size-5" />
        </button>
        <h2 className="text-lg font-semibold">{year}</h2>
        <button
          type="button"
          onClick={() => setDate(addMonths(date, 12))}
          aria-label="Next year"
          className="flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <ChevronRight className="size-5" />
        </button>
      </div>
      <div className="grid flex-1 grid-cols-1 gap-3 overflow-y-auto p-3 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 12 }, (_, monthIndex) => {
          const monthStart = new Date(year, monthIndex, 1)
          const days = monthGridDays(monthStart, 0)
          return (
            <section
              key={monthIndex}
              aria-label={monthLabel(monthStart)}
              className="rounded-xl border border-border bg-background p-3"
            >
              <h3 className="mb-2 text-sm font-medium">{monthLabel(monthStart)}</h3>
              <div className="mb-1 grid grid-cols-7 gap-0.5 text-[10px] text-muted-foreground">
                {WEEKDAY_INITIALS.map((weekday, index) => (
                  <span key={`${weekday}-${index}`} className="text-center">
                    {weekday}
                  </span>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-0.5">
                {days.map((day) => {
                  const inMonth =
                    day.getMonth() === monthIndex && day.getFullYear() === year
                  const colors = inMonth ? byDay.get(dayKey(day)) ?? [] : []
                  const today = isTodayDate(day)
                  return inMonth ? (
                    <button
                      type="button"
                      key={dayKey(day)}
                      aria-label={format(day, 'EEEE, MMMM d, yyyy')}
                      onClick={() => {
                        setDate(day)
                        setView('month')
                      }}
                      className="flex min-w-0 flex-col items-center gap-0.5 rounded-lg py-0.5 transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
                    >
                      <span
                        className={cn(
                          'flex size-6 items-center justify-center rounded-full text-[11px] font-medium',
                          today
                            ? 'bg-primary text-primary-foreground'
                            : 'text-foreground'
                        )}
                      >
                        {day.getDate()}
                      </span>
                      <span className="flex h-1.5 items-center gap-0.5">
                        {colors.slice(0, 3).map((color, index) => (
                          <span
                            key={`${color}-${index}`}
                            className="size-1 rounded-full"
                            style={{ backgroundColor: color }}
                          />
                        ))}
                        {colors.length > 3 && (
                          <span className="size-1 rounded-full bg-muted-foreground" />
                        )}
                      </span>
                    </button>
                  ) : (
                    <span key={dayKey(day)} className="h-8" aria-hidden="true" />
                  )
                })}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}
