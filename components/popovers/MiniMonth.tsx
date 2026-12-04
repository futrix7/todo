'use client'

import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useCalendarStore } from '@/lib/store'
import {
  WEEKDAYS,
  dayKey,
  isSameDate,
  isTodayDate,
  monthGridDays,
  monthLabel,
} from '@/lib/dates'

export function MiniMonth({ onClose }: { onClose: () => void }) {
  const {
    date,
    setDate,
    navigateMonth,
    selectedDay,
    setView,
  } = useCalendarStore()
  const days = monthGridDays(date, 0)

  return (
    <div className="p-3 w-72">
      <div className="flex items-center justify-between mb-3">
        <button
          onClick={() => navigateMonth(-1)}
          className="size-9 rounded-md text-foreground hover:bg-muted transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-offset-1"
        >
          <ChevronLeft className="size-5" />
        </button>
        <h2 className="text-[14px] font-medium text-foreground">{monthLabel(date)}</h2>
        <button
          onClick={() => navigateMonth(1)}
          className="size-9 rounded-md text-foreground hover:bg-muted transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-offset-1"
        >
          <ChevronRight className="size-5" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-[10px] text-muted-foreground uppercase mb-1">
        {WEEKDAYS.map((d) => (
          <div key={d} className="text-center">
            {d}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-0.5">
        {days.map((d) => {
          const current = d.getMonth() !== date.getMonth()
          const tday = isTodayDate(d)
          const sel = selectedDay && isSameDate(d, selectedDay)
          return (
            <button
              key={dayKey(d)}
              onClick={() => {
                setDate(d)
                setView('month')
                onClose()
              }}
              className={cn(
                'size-8 rounded-md text-[12px] flex items-center justify-center transition-colors',
                current ? 'text-muted-foreground' : 'text-foreground',
                tday ? 'bg-primary text-primary-foreground' : '',
                sel ? 'ring-2 ring-primary ring-inset' : ''
              )}
            >
              {d.getDate()}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function cn(...classes: (string | boolean | undefined | null)[]) {
  return classes.filter(Boolean).join(' ')
}
