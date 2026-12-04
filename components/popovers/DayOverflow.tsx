'use client'

import { format } from 'date-fns'
import { CheckCircle2, X } from 'lucide-react'
import { useCalendarStore } from '@/lib/store'
import { Chip } from '@/components/calendar/Chip'
import { dayKey, monthLabel } from '@/lib/dates'

interface DayOverflowProps {
  date: Date
  onClose: () => void
}

export function DayOverflow({ date, onClose }: DayOverflowProps) {
  const { itemsForDay, openTaskDetails } = useCalendarStore()
  const items = itemsForDay(date)

  return (
    <div className="p-3 w-80">
      <div className="mb-3 flex items-center gap-2">
        <span className="text-[11px] uppercase tracking-tighter text-muted-foreground">
          {format(date, 'EEEE')}
        </span>
        <span className="text-3xl font-medium text-foreground">{date.getDate()}</span>
        <span className="ml-auto text-[12px] text-muted-foreground">{monthLabel(date)}</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close day agenda"
          className="rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X className="size-4" />
        </button>
      </div>
      <div className="flex flex-col gap-1.5">
        {items.map((i) =>
          i.summary ? (
            <div
              key={i.id}
              className="flex h-[22px] items-center gap-1.5 rounded-md bg-muted px-2 text-xs text-foreground"
            >
              <CheckCircle2 className="size-3.5 shrink-0" />
              <span>{i.summary.count} pending tasks</span>
            </div>
          ) : (
            <Chip
              key={i.id}
              occurrence={{ id: `${i.id}#${dayKey(date)}`, item: i, date: dayKey(date) }}
              onItemClick={openTaskDetails}
            />
          )
        )}
        {items.length === 0 && (
          <div className="py-2 text-[12px] text-muted-foreground text-center">No tasks</div>
        )}
      </div>
    </div>
  )
}
