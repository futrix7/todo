'use client'

import { useMemo } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useCalendarStore } from '@/lib/store'
import { expandItems } from '@/lib/rrule'
import {
  addMonths,
  endOfMonth,
  format,
  isTodayDate,
  parseISO,
  formatShortTime,
  startOfMonth,
} from '@/lib/dates'
import { cn } from '@/lib/utils'

export function AgendaView() {
  const {
    date,
    setDate,
    items,
    setSelectedDay,
    toggleItem,
    isTaskComplete,
    openTaskDetails,
  } = useCalendarStore()

  const start = startOfMonth(date)
  const end = endOfMonth(addMonths(date, 1))
  const occurrences = useMemo(() => expandItems(items, start, end), [items, start, end])

  const byDay = useMemo(() => {
    const map = new Map<string, typeof occurrences>()
    for (const occ of occurrences) {
      const arr = map.get(occ.date) ?? []
      arr.push(occ)
      map.set(occ.date, arr)
    }
    return map
  }, [occurrences])

  const keys = useMemo(() => [...byDay.keys()].sort(), [byDay])

  return (
    <div className="flex h-full w-full flex-col">
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-border px-3">
        <button
          onClick={() => setDate(addMonths(date, -1))}
          className="size-9 rounded-md text-foreground hover:bg-muted transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-offset-1"
        >
          <ChevronLeft className="size-5" />
        </button>
        <h2 className="text-[22px] font-normal text-foreground">Schedule</h2>
        <button
          onClick={() => setDate(addMonths(date, 1))}
          className="size-9 rounded-md text-foreground hover:bg-muted transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-offset-1"
        >
          <ChevronRight className="size-5" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-3">
        {keys.map((k) => {
          const day = parseISO(k)
          const occs = byDay.get(k) ?? []
          return (
            <div key={k} className="mb-3">
              <div className="flex items-center gap-2 px-2 mb-1">
                <span className="text-[11px] uppercase tracking-tighter text-muted-foreground">{format(day, 'EEE')}</span>
                <span className={cn('text-[15px] font-medium', isTodayDate(day) ? 'text-primary' : 'text-foreground')}>
                  {format(day, 'MMM d')}
                </span>
              </div>
              <div className="space-y-1">
                {occs.map((o) => {
                  const item = o.item
                  const done =
                    isTaskComplete(item.id, o.date)
                  const start = parseISO(item.start)
                  return (
                    <div
                      key={o.id}
                      role="button"
                      tabIndex={0}
                      aria-label={`${item.title}, ${format(day, 'EEEE, MMMM d, yyyy')}`}
                      onClick={(event) => {
                        setSelectedDay(day)
                        const rect = event.currentTarget.getBoundingClientRect()
                        openTaskDetails(item.id, {
                          x: rect.left,
                          y: rect.top,
                          w: rect.width,
                          h: rect.height,
                        }, o.date)
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault()
                          setSelectedDay(day)
                          const rect = event.currentTarget.getBoundingClientRect()
                          openTaskDetails(item.id, {
                            x: rect.left,
                            y: rect.top,
                            w: rect.width,
                            h: rect.height,
                          }, o.date)
                        }
                      }}
                      className="flex gap-3 items-start px-3 py-2 rounded-lg hover:bg-muted/40 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-1"
                    >
                      <div className="mt-1 flex">
                        {item.allDay ? (
                          <span className="text-[11px] text-muted-foreground">All day</span>
                        ) : (
                          <span className="text-[12px] font-bold text-foreground">{formatShortTime(start)}</span>
                        )}
                      </div>
                      <div className="flex flex-col min-w-0">
                        <div className="flex items-center gap-2">
                          <div className="size-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                          <span className={cn('text-sm truncate', done ? 'line-through opacity-60' : '')} title={item.title}>
                            {item.title}
                          </span>
                        </div>
                        <button
                          onClick={(e) => { e.stopPropagation(); toggleItem(item.id, o.date) }}
                          className="size-4 rounded border border-current shrink-0 text-foreground"
                          aria-pressed={done}
                        >
                          {done && <span className="size-2">✓</span>}
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}
        {keys.length === 0 && (
          <div className="mt-10 text-center text-[13px] text-muted-foreground">No tasks</div>
        )}
      </div>
    </div>
  )
}
