'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { motion, type PanInfo } from 'framer-motion'
import { useCalendarStore } from '@/lib/store'
import { expandItems } from '@/lib/rrule'
import {
  WEEKDAYS,
  dayKey,
  endOfMonth,
  isSameDate,
  isTodayDate,
  monthLabel,
  startOfMonth,
  weeksInMonth,
} from '@/lib/dates'
import { cn } from '@/lib/utils'
import { DayCell } from './DayCell'
import { useCalendarBreakpoints } from './useCalendarBreakpoints'

export function MonthGrid() {
  const {
    date,
    navigateMonth,
    firstDayOfWeek,
    items,
    today,
    density,
    setSelectedDay,
    navDirection,
    openDayOverflow,
  } = useCalendarStore()
  const { isMobile } = useCalendarBreakpoints()

  const weeks = useMemo(() => weeksInMonth(date, firstDayOfWeek), [date, firstDayOfWeek])
  const flatDays = useMemo(() => weeks.flat(), [weeks])

  const occurrences = useMemo(() => {
    const first = startOfMonth(date)
    const last = endOfMonth(date)
    return expandItems(items, first, last)
  }, [items, date])

  const itemsByDay = useMemo(() => {
    const map = new Map<string, typeof items>()
    for (const occ of occurrences) {
      const arr = map.get(occ.date) ?? []
      arr.push(occ.item)
      map.set(occ.date, arr)
    }
    return map
  }, [occurrences])

  const gridRef = useRef<HTMLDivElement>(null)
  const hasGridFocus = useRef(false)
  const [cellHeight, setCellHeight] = useState(0)
  const [focusedIndex, setFocusedIndex] = useState(() =>
    Math.max(0, flatDays.findIndex((day) => isSameDate(day, today)))
  )

  const maxChips = useMemo(() => {
    if (!cellHeight) return 4
    return Math.max(1, Math.floor((cellHeight - 52) / (density === 'compact' ? 22 : 26)))
  }, [cellHeight, density])

  useEffect(() => {
    const el = gridRef.current
    if (!el) return
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const h = entry.contentRect.height
        setCellHeight(Math.round(h / weeks.length))
      }
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [weeks.length])

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        const currentIndex = focusedIndex < 0 ? 0 : focusedIndex
        let next = currentIndex
        hasGridFocus.current = true
        const cols = 7
        if (e.key === 'ArrowRight') next = (currentIndex + 1) % flatDays.length
        if (e.key === 'ArrowLeft') next = (currentIndex - 1 + flatDays.length) % flatDays.length
        if (e.key === 'ArrowDown') next = Math.min(currentIndex + cols, flatDays.length - 1)
        if (e.key === 'ArrowUp') next = Math.max(currentIndex - cols, 0)
        setFocusedIndex(next)
        setSelectedDay(flatDays[next])
      }
    },
    [flatDays, focusedIndex, setSelectedDay]
  )

  useEffect(() => {
    if (focusedIndex < 0 || !hasGridFocus.current) return
    const cell = gridRef.current?.querySelector<HTMLElement>(
      `[data-calendar-cell-index="${focusedIndex}"]`
    )
    cell?.focus()
  }, [focusedIndex])

  const handleDragEnd = (
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    const { delta, velocity } = info
    if (delta.x < -40 || velocity.x < -0.4) navigateMonth(1)
    else if (delta.x > 40 || velocity.x > 0.4) navigateMonth(-1)
  }

  return (
    <motion.div
      key={monthLabel(date)}
      initial={{ opacity: 0, x: navDirection * 24 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.2 }}
      className="flex h-full w-full flex-col"
      drag={isMobile ? 'x' : false}
      dragConstraints={{ left: 0, right: 0 }}
      onDragEnd={isMobile ? handleDragEnd : undefined}
    >
      <div className="flex h-9 shrink-0 select-none divide-x divide-border border-b border-border bg-background">
        {WEEKDAYS.map((_, i) => {
          const weekday = WEEKDAYS[(firstDayOfWeek + i) % WEEKDAYS.length]
          const colToday =
            isTodayDate(today) &&
            today.getMonth() === date.getMonth() &&
            today.getFullYear() === date.getFullYear() &&
            (firstDayOfWeek + i) % WEEKDAYS.length === today.getDay()
          return (
            <div
              key={weekday}
              className={cn(
                'flex-1 text-center text-[11px] font-medium uppercase tracking-[0.8px] leading-none py-2',
                colToday ? 'text-primary' : 'text-muted-foreground'
              )}
            >
              {weekday}
            </div>
          )
        })}
      </div>

      <div className="relative min-h-0 flex-1">
        <div
          ref={gridRef}
          onKeyDown={handleKeyDown}
          role="grid"
          aria-label="Calendar month grid"
          className="grid h-full w-full grid-cols-7 gap-px border border-border bg-border outline-none"
          style={{ gridTemplateRows: `repeat(${weeks.length}, minmax(0, 1fr))` }}
        >
          {flatDays.map((day, i) => {
            const dayItems = itemsByDay.get(dayKey(day)) ?? []
            return (
              <DayCell
                key={dayKey(day)}
                day={day}
                month={date}
                items={dayItems}
                maxChips={maxChips}
                compact={isMobile}
                focused={focusedIndex === i}
                index={i}
                onDayPress={(day) => {
                  setSelectedDay(day)
                  openDayOverflow(day)
                }}
              />
            )
          })}
        </div>
      </div>
    </motion.div>
  )
}
