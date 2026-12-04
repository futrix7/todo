'use client'

import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Menu,
  Plus,
} from 'lucide-react'
import { addDays, addMonths, format } from 'date-fns'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { MiniMonth } from '@/components/popovers/MiniMonth'
import { ViewMenu } from '@/components/popovers/ViewMenu'
import { useCalendarStore, type View } from '@/lib/store'
import { monthLabel } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { useCalendarBreakpoints } from './useCalendarBreakpoints'

const ICON_BUTTON =
  'flex size-10 items-center justify-center text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

const MOBILE_VIEWS: { id: View; label: string }[] = [
  { id: 'month', label: 'Month' },
  { id: 'week', label: 'Week' },
  { id: 'day', label: 'Day' },
  { id: 'four-days', label: '4 days' },
  { id: 'year', label: 'Year' },
  { id: 'schedule', label: 'Schedule' },
]

export function Header() {
  const { isMobile, isTablet } = useCalendarBreakpoints()
  const [mobileSheet, setMobileSheet] = useState(false)
  const [miniMonthOpen, setMiniMonthOpen] = useState(false)
  const {
    date,
    today,
    view,
    navDirection,
    tasksView,
    navigateMonth,
    setDate,
    setView,
    setTasksView,
    openQuickCreate,
  } = useCalendarStore()

  function navigate(direction: 1 | -1) {
    if (view === 'day') setDate(addDays(date, direction))
    else if (view === 'week') setDate(addDays(date, direction * 7))
    else if (view === 'four-days') setDate(addDays(date, direction * 4))
    else if (view === 'year') setDate(addMonths(date, direction * 12))
    else navigateMonth(direction)
  }

  function renderMonthPicker() {
    return (
      <Popover open={miniMonthOpen} onOpenChange={setMiniMonthOpen}>
        <PopoverTrigger
          render={
            <button
              type="button"
              className="max-w-full truncate text-center text-lg font-medium tracking-tight text-foreground transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:text-xl"
              aria-label={`Choose a date, currently ${monthLabel(date)}`}
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={format(date, 'yyyy-MM')}
                  initial={{ opacity: 0, x: navDirection * 24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: navDirection * -24 }}
                  transition={{ duration: 0.2 }}
                  className="inline-block"
                >
                  {monthLabel(date)}
                </motion.span>
              </AnimatePresence>
            </button>
          }
        />
        <PopoverContent
          align="start"
          className="w-72 rounded-xl border border-border bg-popover p-0 shadow-xl"
        >
          <MiniMonth onClose={() => setMiniMonthOpen(false)} />
        </PopoverContent>
      </Popover>
    )
  }

  return (
    <>
      <header className="relative z-20 grid h-16 shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2 border-b border-border bg-background px-3 sm:gap-3 sm:px-4">
        {isMobile ? (
          <>
            <button
              type="button"
              onClick={() => setMobileSheet(true)}
              className={ICON_BUTTON}
              aria-label="Open calendar navigation"
            >
              <Menu className="size-5" />
            </button>
            <div className="min-w-0 flex-1">{renderMonthPicker()}</div>
            <button
              type="button"
              onClick={() => setDate(today)}
              className={ICON_BUTTON}
              aria-label="Go to today"
            >
              <CalendarDays className="size-5" />
            </button>
          </>
        ) : (
          <>
            <div className="flex min-w-0 items-center gap-1">
              <button
                type="button"
                onClick={() => setDate(today)}
                className="h-10 border border-border px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => navigate(-1)}
                aria-label="Previous period"
                className={ICON_BUTTON}
              >
                <ChevronLeft className="size-5" />
              </button>
              <button
                type="button"
                onClick={() => navigate(1)}
                aria-label="Next period"
                className={ICON_BUTTON}
              >
                <ChevronRight className="size-5" />
              </button>
            </div>
            <div className="flex min-w-0 justify-center">{renderMonthPicker()}</div>
            <div className="flex min-w-0 items-center justify-end gap-2">
              <ViewMenu compact={isTablet} />
              <button
                type="button"
                onClick={() => openQuickCreate(today)}
                className="flex h-10 items-center gap-2 bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <Plus className="size-4" />
                <span className="hidden sm:inline">Add task</span>
              </button>
            </div>
          </>
        )}
      </header>

      <Sheet open={mobileSheet} onOpenChange={setMobileSheet}>
        <SheetContent
          side="bottom"
          className="rounded-none border-t border-border bg-popover p-4"
        >
          <SheetHeader>
            <SheetTitle>Calendar views</SheetTitle>
          </SheetHeader>
          <div className="grid grid-cols-2 gap-2">
            {MOBILE_VIEWS.map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => {
                  setView(option.id)
                  setMobileSheet(false)
                }}
                aria-pressed={view === option.id}
                className={cn(
                  'min-h-12 border-b border-border px-3 py-3 text-left text-sm text-foreground transition-colors hover:bg-muted',
                  view === option.id && 'border-primary bg-primary/10 text-primary'
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
          <div className="mt-4 flex items-center justify-between border-t border-border pt-4">
            <button
              type="button"
              onClick={() => {
                setTasksView(!tasksView)
                setMobileSheet(false)
              }}
              className="text-sm text-muted-foreground hover:text-foreground"
            >
              {tasksView ? 'Back to calendar' : 'Open tasks'}
            </button>
          </div>
        </SheetContent>
      </Sheet>
    </>
  )
}
