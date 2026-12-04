'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useDroppable } from '@dnd-kit/core'
import { Chip } from '@/components/calendar/Chip'
import { useCalendarStore } from '@/lib/store'
import {
  addMinutes,
  dayKey,
  format,
  formatShortTime,
  isSameDate,
  minutesOfDay,
} from '@/lib/dates'
import type { Occurrence } from '@/lib/storage'
import { cn } from '@/lib/utils'

const HOUR_HEIGHT = 48

interface TimeGridProps {
  days: Date[]
  items: Occurrence[]
  onRangeSelect?: (start: Date, end: Date) => void
}

export function TimeGrid({ days, items, onRangeSelect }: TimeGridProps) {
  const { openTaskDetails, selectedDay, setSelectedDay } = useCalendarStore()
  const containerRef = useRef<HTMLDivElement>(null)

  const itemsByDay = useMemo(() => {
    const map = new Map<string, Occurrence[]>()
    for (const occ of items) {
      const arr = map.get(occ.date) ?? []
      arr.push(occ)
      map.set(occ.date, arr)
    }
    return map
  }, [items])

  const [selecting, setSelecting] = useState<{ startY: number; col: number } | null>(null)
  const [selectRect, setSelectRect] = useState<{ top: number; height: number } | null>(null)

  const handlePointerDown = useCallback((e: React.PointerEvent, col: number) => {
    const rect = e.currentTarget.getBoundingClientRect()
    setSelecting({ startY: e.clientY - rect.top, col })
    setSelectRect({ top: e.clientY - rect.top, height: 0 })
  }, [])

  const handlePointerMove = useCallback((e: PointerEvent) => {
    if (!selecting || !containerRef.current) return
    const rect = containerRef.current.getBoundingClientRect()
    const y = Math.max(0, Math.min(e.clientY - rect.top, 24 * HOUR_HEIGHT))
    setSelectRect({ top: Math.min(selecting.startY, y), height: Math.abs(y - selecting.startY) })
  }, [selecting])

  const handlePointerUp = useCallback(() => {
    if (!selecting || !selectRect) return
    const startMin = Math.floor(Math.min(selecting.startY, selectRect.top) / HOUR_HEIGHT) * 60
    const endMin = Math.ceil(Math.max(selecting.startY, selectRect.top + selectRect.height) / HOUR_HEIGHT) * 60
    setSelecting(null)
    setSelectRect(null)
    if (endMin - startMin >= 15 && onRangeSelect) {
      const start = addMinutes(new Date(days[selecting.col]), startMin)
      const end = addMinutes(new Date(days[selecting.col]), endMin)
      onRangeSelect(start, end)
    }
  }, [selecting, selectRect, days, onRangeSelect])

  useEffect(() => {
    window.addEventListener('pointermove', handlePointerMove)
    window.addEventListener('pointerup', handlePointerUp)
    return () => {
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', handlePointerUp)
    }
  }, [handlePointerMove, handlePointerUp])

  const now = new Date()
  const columnTemplate = `repeat(${days.length}, minmax(0, 1fr))`
  const fullGridTemplate = `4rem ${columnTemplate}`

  return (
    <div className="flex h-full min-h-0 w-full flex-col touch-none">
      <div
        className="grid shrink-0 border-b border-border bg-background"
        style={{ gridTemplateColumns: fullGridTemplate }}
      >
        <div className="border-r border-border" aria-hidden="true" />
        {days.map((day) => {
          const today = isSameDate(day, now)
          const selected = selectedDay && isSameDate(day, selectedDay)
          return (
            <button
              key={dayKey(day)}
              type="button"
              onClick={() => setSelectedDay(day)}
              aria-label={format(day, 'EEEE, MMMM d, yyyy')}
              className="flex h-[68px] min-w-0 flex-col items-center justify-center gap-1 border-r border-border text-foreground transition-colors hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-ring"
            >
              <span className={cn(
                'text-[10px] font-semibold uppercase tracking-[0.08em]',
                today ? 'text-primary' : 'text-muted-foreground'
              )}>
                {format(day, 'EEE')}
              </span>
              <span className={cn(
                'flex size-9 items-center justify-center rounded-full text-base font-medium',
                today
                  ? 'bg-primary text-primary-foreground'
                  : selected
                    ? 'ring-2 ring-primary text-foreground'
                    : 'text-foreground'
              )}>
                {day.getDate()}
              </span>
            </button>
          )
        })}
      </div>

      <div
        className="grid shrink-0 border-b border-border bg-background"
        style={{ gridTemplateColumns: fullGridTemplate }}
      >
        <div className="flex min-h-12 items-center border-r border-border px-2 text-[10px] font-medium text-muted-foreground">
          All day
        </div>
        {days.map((day) => (
          <div
            key={dayKey(day)}
            className="flex min-h-12 min-w-0 flex-col gap-1 border-r border-border px-1 py-1"
          >
            {itemsByDay
              .get(dayKey(day))
              ?.filter((occurrence) => occurrence.item.allDay)
              .map((occurrence) => (
                <Chip key={occurrence.id} occurrence={occurrence} />
              ))}
          </div>
        ))}
      </div>

      <div className="flex min-h-0 flex-1 overflow-y-auto">
        <div className="w-16 shrink-0">
          {Array.from({ length: 24 }, (_, hour) => (
            <div
              key={hour}
              className="relative h-12 border-b border-border text-[10px] text-muted-foreground"
            >
              <span className="absolute -top-2 right-2 bg-background px-0.5">
                {hour === 0
                  ? '12 AM'
                  : hour === 12
                    ? '12 PM'
                    : `${hour % 12 || 12} ${hour >= 12 ? 'PM' : 'AM'}`}
              </span>
            </div>
          ))}
        </div>
        <div
          ref={containerRef}
          className="relative min-h-[1152px] min-w-0 flex-1"
          style={{ height: 24 * HOUR_HEIGHT }}
        >
          {Array.from({ length: 24 }, (_, h) => (
            <div
              key={h}
              className="absolute left-0 right-0 h-px bg-border"
              style={{ top: `${h * HOUR_HEIGHT}px` }}
            />
          ))}
          {days.map((d, col) => (
            <TimeGridDropColumn
              key={dayKey(d)}
              day={d}
              className="absolute left-0 top-0 bottom-0 border-r border-border relative"
              style={{ left: `${(col / days.length) * 100}%`, width: `${100 / days.length}%` }}
              onPointerDown={(e) => handlePointerDown(e, col)}
            >
              {itemsByDay.get(dayKey(d))?.filter((o) => !o.item.allDay).map((o) => {
                const item = o.item
                const start = new Date(item.start)
                const end = item.end ? new Date(item.end) : addMinutes(start, 60)
                const top = (minutesOfDay(start) / 60) * HOUR_HEIGHT
                const duration = Math.max(0, (end.getTime() - start.getTime()) / 60_000)
                const height = Math.max((duration / 60) * HOUR_HEIGHT, 26)
                return (
                  <div
                    key={o.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`${item.title}, ${formatShortTime(start)}`}
                    className={cn(
                      'absolute left-2 right-2 rounded-[6px] px-1.5 py-0.5 text-[11px] font-medium truncate cursor-pointer',
                      'bg-primary/15 text-foreground',
                      'focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-1'
                    )}
                    style={{
                      top: `${top}px`,
                      height: `${height}px`,
                    }}
                    onClick={(e) => {
                      e.stopPropagation()
                      const rect = e.currentTarget.getBoundingClientRect()
                      openTaskDetails(item.id, {
                        x: rect.left,
                        y: rect.top,
                        w: rect.width,
                        h: rect.height,
                      }, dayKey(d))
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        const rect = e.currentTarget.getBoundingClientRect()
                        openTaskDetails(item.id, {
                          x: rect.left,
                          y: rect.top,
                          w: rect.width,
                          h: rect.height,
                        }, dayKey(d))
                      }
                    }}
                  >
                    <div className="size-1.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                    <span className="font-bold">{formatShortTime(start)}</span>
                    <span className="truncate block min-w-0">{item.title}</span>
                  </div>
                )
              })}
              {isSameDate(d, now) && (
                <>
                  <div className="absolute left-0 right-0 h-[2px] bg-destructive" style={{ top: `${(minutesOfDay(now) / 60) * HOUR_HEIGHT}px` }} />
                  <div className="absolute left-0 size-2.5 rounded-full bg-destructive" style={{ top: `${(minutesOfDay(now) / 60) * HOUR_HEIGHT - 1.25}px` }} />
                  <div className="absolute left-1 text-[10px] font-medium text-destructive" style={{ top: `${(minutesOfDay(now) / 60) * HOUR_HEIGHT - 14}px` }}>
                    Today
                  </div>
                </>
              )}
              {selecting && selectRect && selecting.col === col && (
                <div
                  className="absolute left-1 right-1 rounded-[6px] bg-primary/20 border border-primary/50"
                  style={{ top: `${selectRect.top}px`, height: `${selectRect.height}px` }}
                />
              )}
            </TimeGridDropColumn>
          ))}
        </div>
      </div>
    </div>
  )
}

function TimeGridDropColumn({
  day,
  className,
  style,
  onPointerDown,
  children,
}: {
  day: Date
  className: string
  style: React.CSSProperties
  onPointerDown: React.PointerEventHandler<HTMLDivElement>
  children: React.ReactNode
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `time-cell-${dayKey(day)}`,
    data: { day },
  })

  return (
    <div
      ref={setNodeRef}
      className={cn(className, isOver && 'bg-primary/5')}
      style={style}
      onPointerDown={onPointerDown}
    >
      {children}
    </div>
  )
}
