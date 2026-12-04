'use client'

import { useDraggable } from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import { Check, CheckCircle2 } from 'lucide-react'
import { motion } from 'framer-motion'
import { useCalendarStore } from '@/lib/store'
import type { Item } from '@/lib/storage'
import { formatShortTime, parseDay } from '@/lib/dates'

interface ChipProps {
  occurrence: { id: string; item: Item; date: string }
  compact?: boolean
  onItemClick?: (id: string) => void
}

const chipBase =
  'relative flex items-center gap-1.5 px-1.5 py-0.5 rounded-[6px] h-[22px] text-xs font-medium whitespace-nowrap transition-colors hover:brightness-110 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2'

function bgClasses(item: Item, done: boolean) {
  if (item.summary) return 'bg-muted text-foreground'
  if (item.allDay)
    return done
      ? 'bg-primary/15 text-foreground line-through opacity-60'
      : 'bg-primary/15 text-foreground'
  return 'bg-transparent text-foreground'
}

export function Chip({ occurrence, compact = false, onItemClick }: ChipProps) {
  const { item, date } = occurrence
  const {
    toggleItem,
    isTaskComplete,
    openTaskDetails,
    openDayOverflow,
    setDraggedId,
  } = useCalendarStore()
  const done = isTaskComplete(item.id, date)
  const { attributes, listeners, setNodeRef, transform } = useDraggable({
    id: occurrence.id,
    data: { item, occurrence },
  })

  const isTimed = !item.allDay
  const time = item.start ? formatShortTime(new Date(item.start)) : ''
  const hasCheckbox = !item.summary
  const style: React.CSSProperties = {
    ...(transform ? { transform: CSS.Transform.toString(transform) } : {}),
  }
  const title = item.summary ? `${item.summary.count} pending tasks` : item.title
  const cls = `${chipBase} ${bgClasses(item, done)} ${compact ? 'max-w-[130px]' : 'w-full'}`
  const checkbox = (
    <motion.button
      type="button"
      aria-label={done ? `Mark ${title} incomplete` : `Mark ${title} complete`}
      aria-pressed={done}
      whileTap={{ scale: 0.82 }}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation()
        if (!item.summary) toggleItem(item.id, date)
      }}
      className="flex size-3.5 shrink-0 items-center justify-center rounded-full border border-current focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
    >
      {done && <Check className="size-2.5" />}
    </motion.button>
  )

  return (
    <motion.div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      whileTap={{ scale: 0.96 }}
      data-calendar-chip
      role="button"
      tabIndex={-1}
      className={cls}
      onClick={(e) => {
        e.stopPropagation()
        setDraggedId(null)
        if (item.summary) {
          openDayOverflow(parseDay(date))
          return
        }
        onItemClick?.(item.id)
        const rect = e.currentTarget.getBoundingClientRect()
        openTaskDetails(item.id, {
          x: rect.left,
          y: rect.top,
          w: rect.width,
          h: rect.height,
        }, date)
      }}
    >
      {item.summary ? (
        <CheckCircle2 className="size-3.5 text-foreground shrink-0" />
      ) : isTimed ? (
        <>
          <div
            className="size-1.5 rounded-full shrink-0"
            style={{ backgroundColor: item.color }}
          />
          {time && (
            <span className="text-foreground font-bold text-[10px] leading-none shrink-0">
              {time}
            </span>
          )}
          {hasCheckbox && checkbox}
          <span className="truncate">{title}</span>
        </>
      ) : (
        <>
          {hasCheckbox && checkbox}
          <span className="truncate">{title}</span>
        </>
      )}
    </motion.div>
  )
}
