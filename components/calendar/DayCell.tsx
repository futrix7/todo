'use client'

import { useDroppable } from '@dnd-kit/core'
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover'
import { Plus } from 'lucide-react'
import { useCalendarStore } from '@/lib/store'
import { Chip } from './Chip'
import { DayOverflow } from '@/components/popovers/DayOverflow'
import type { Item } from '@/lib/storage'
import {
  dayKey,
  format,
  formatDay,
  isTodayDate,
} from '@/lib/dates'
import { cn } from '@/lib/utils'

interface DayCellProps {
  day: Date
  month: Date
  items: Item[]
  maxChips?: number
  compact?: boolean
  focused?: boolean
  onDayPress?: (day: Date) => void
  index?: number
}

export function DayCell({ day, month, items, maxChips = 4, compact, focused, onDayPress, index }: DayCellProps) {
  const {
    openQuickCreate,
    openDayOverflow,
    closeDayOverflow,
    setDraggedId,
    setSelectedDay,
    openTaskDetails,
    dayOverflow,
  } = useCalendarStore()
  const today = isTodayDate(day)
  const currentMonth = month.getMonth() === day.getMonth() && month.getFullYear() === day.getFullYear()
  const firstCell = index === 0
  const showMonthLabel = day.getDate() === 1 || firstCell
  const summary = items.find((i) => !!i.summary)
  const displayItems = summary ? [summary] : items.slice(0, maxChips)
  const overflowCount = summary ? 0 : Math.max(0, items.length - maxChips)
  const { setNodeRef, isOver } = useDroppable({
    id: `cell-${dayKey(day)}`,
    data: { day },
  })

  const ariaLabel = `${format(day, 'EEEE, MMMM d, yyyy')}${
    summary ? `, ${summary.summary?.count ?? 0} pending tasks` : items.length ? `, ${items.length} items` : ''
  }`

  const handleCellClick = (e: React.MouseEvent) => {
    if (compact) {
      onDayPress?.(day)
      return
    }
    if ((e.target as HTMLElement).closest('[data-calendar-chip]')) return
    openQuickCreate(day)
  }

  const ovOpen =
    dayOverflow.open &&
    Boolean(dayOverflow.date) &&
    dayKey(dayOverflow.date ?? day) === dayKey(day)

  return (
    <Popover
      open={ovOpen}
      onOpenChange={(open) => {
        if (open) return
        if (ovOpen) closeDayOverflow()
      }}
    >
      <PopoverTrigger
        nativeButton={false}
        render={(triggerProps) => (
          <div
            ref={setNodeRef}
            {...triggerProps}
            role="gridcell"
            aria-label={ariaLabel}
            data-calendar-cell-index={index}
            tabIndex={focused ? 0 : -1}
            onFocus={() => setSelectedDay(day)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                if (compact) onDayPress?.(day)
                else openQuickCreate(day)
              }
            }}
            onClick={handleCellClick}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setDraggedId(null)
            }}
            className={cn(
              'relative min-w-0 transition-colors duration-150',
              currentMonth ? 'bg-background' : 'bg-muted/35',
              'hover:bg-muted/40 cursor-pointer',
              'flex flex-col min-h-0',
              isOver ? 'bg-primary/5 outline-1 outline-primary/40 outline-offset-[-1px]' : '',
              today ? 'ring-1 ring-primary/60' : '',
              'focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-offset-2 outline-none'
            )}
          >
            <div className="flex h-[44px] shrink-0 flex-col items-center pt-1">
              <span className="h-3 max-w-full truncate text-[10px] font-medium uppercase leading-3 tracking-tighter text-muted-foreground">
                {showMonthLabel ? format(day, 'MMM') : '\u00a0'}
              </span>
              <div className="flex h-7 items-center justify-center">
                {today ? (
                  <div className="flex size-7 items-center justify-center rounded-full bg-primary">
                    <span className="text-[11px] font-medium text-primary-foreground">{formatDay(day)}</span>
                  </div>
                ) : (
                  <span className={cn(
                    'text-xs font-medium leading-none',
                    !currentMonth ? 'text-muted-foreground' : 'text-foreground'
                  )}>
                    {formatDay(day)}
                  </span>
                )}
              </div>
            </div>

            <div className="mt-1 flex min-h-0 flex-1 flex-col">
              <div className="mx-1 mb-1 flex w-[calc(100%-8px)] min-h-[24px] flex-col gap-1">
                {compact ? (
                  <div className="flex flex-wrap gap-1">
                    {items.slice(0, 3).map((i) => (
                      <div key={i.id} className="size-1.5 rounded-full" style={{ backgroundColor: i.color }} title={i.title} />
                    ))}
                    {items.length > 3 && <div className="size-1.5 rounded-full bg-muted-foreground" />}
                  </div>
                ) : (
                  displayItems.map((occ) => (
                    <Chip
                      key={occ.id}
                      occurrence={{ id: occ.id, item: occ, date: dayKey(day) }}
                      onItemClick={openTaskDetails}
                    />
                  ))
                )}
                {overflowCount > 0 && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      openDayOverflow(day)
                    }}
                    className="flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-primary transition-colors hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-1"
                  >
                    <Plus className="size-3.5" /> +{overflowCount} more
                  </button>
                )}
              </div>
            </div>

            {ovOpen && !compact && (
              <PopoverContent
                side="bottom"
                sideOffset={6}
                className="max-h-[60vh] w-80 overflow-y-auto p-0"
              >
                <DayOverflow date={day} onClose={closeDayOverflow} />
              </PopoverContent>
            )}
          </div>
        )}
      />
    </Popover>
  )
}
