'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  DndContext,
  type DragEndEvent,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useDndContext,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { addDays, addMonths, format } from 'date-fns'
import { toast } from 'sonner'
import { useCalendarStore } from '@/lib/store'
import { dayKey, parseISO } from '@/lib/dates'
import { expandItems } from '@/lib/rrule'
import type { Item } from '@/lib/storage'
import type { TaskGroup } from '@/lib/types'
import { useAuth } from '@/lib/auth'
import { loadTaskGroups, saveTask } from '@/lib/supabase/task-data'
import { taskFromForm, TaskEditorDialog } from '@/components/task-editor-dialog'
import { useSupabaseDataStatus } from '@/components/supabase-data-provider'
import { DayOverflow } from '@/components/popovers/DayOverflow'
import { TaskDetails } from '@/components/popovers/TaskDetails'
import { ShortcutsDialog } from '@/components/dialogs/ShortcutsDialog'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { cn } from '@/lib/utils'
import { AgendaView } from './AgendaView'
import { DayView } from './DayView'
import { DeleteToast } from './DeleteToast'
import { Header } from './Header'
import { MonthGrid } from './MonthGrid'
import { TasksPanel } from './TasksPanel'
import { TimeGrid } from './TimeGrid'
import { WeekView } from './WeekView'
import { YearView } from './YearView'
import { useCalendarBreakpoints } from './useCalendarBreakpoints'

function ChipGhost() {
  const { active } = useDndContext()
  const item = active?.data.current?.item
  if (!item) return null

  return (
    <div
      className="flex items-center gap-2 rounded-md border border-border bg-primary/15 px-2 py-1 text-xs font-medium text-foreground shadow-lg"
      aria-hidden="true"
    >
      <span className="size-3.5 rounded-full border border-current" />
      <span className="max-w-[220px] truncate">{item.title}</span>
    </div>
  )
}

export function CalendarShell() {
  const {
    view,
    date,
    quickCreate,
    taskDetailsId,
    taskDetailsAnchor,
    taskDetailsDate,
    dayOverflow,
    shortcutsOpen,
    tasksView,
    today,
    storageError,
    setDate,
    navigateMonth,
    setView,
    closeQuickCreate,
    closeTaskDetails,
    closeDayOverflow,
    toggleShortcuts,
    openQuickCreate,
    init,
    setDraggedId,
    updateItem,
  } = useCalendarStore()
  const { user, authReady } = useAuth()
  const { reportError } = useSupabaseDataStatus()
  const [loadedTaskGroups, setLoadedTaskGroups] = useState<{
    userId: string
    groups: TaskGroup[]
  } | null>(null)
  const taskGroups =
    loadedTaskGroups && user?.id && loadedTaskGroups.userId === user.id
      ? loadedTaskGroups.groups
      : []
  const { isMobile } = useCalendarBreakpoints()
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor)
  )

  useEffect(() => {
    if (authReady) init(user?.id ?? null)
  }, [authReady, init, user?.id])

  useEffect(() => {
    if (!user?.id) return
    let active = true
    loadTaskGroups(user.id)
      .then((groups) => {
        if (active) setLoadedTaskGroups({ userId: user.id, groups })
      })
      .catch(reportError)
    return () => {
      active = false
    }
  }, [reportError, user?.id])

  const navigate = useCallback(
    (direction: 1 | -1) => {
      if (view === 'day') setDate(addDays(date, direction))
      else if (view === 'week') setDate(addDays(date, direction * 7))
      else if (view === 'four-days') setDate(addDays(date, direction * 4))
      else if (view === 'year') setDate(addMonths(date, direction * 12))
      else navigateMonth(direction)
    },
    [date, navigateMonth, setDate, view]
  )

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target
      if (
        target instanceof HTMLElement &&
        target.matches('input, textarea, select, [contenteditable="true"]')
      ) {
        return
      }

      switch (event.key) {
        case 't':
        case 'T':
          setDate(today)
          break
        case 'j':
        case 'n':
        case 'N':
        case 'J':
          navigate(1)
          break
        case 'k':
        case 'p':
        case 'P':
        case 'K':
          navigate(-1)
          break
        case 'm':
        case 'M':
          setView('month')
          break
        case 'w':
        case 'W':
          setView('week')
          break
        case 'd':
        case 'D':
          setView('day')
          break
        case 'y':
        case 'Y':
          setView('year')
          break
        case 'a':
        case 'A':
          setView('schedule')
          break
        case 'x':
        case 'X':
          setView('four-days')
          break
        case 'c':
        case 'C':
          openQuickCreate(today)
          break
        case 'Escape':
          closeQuickCreate()
          closeTaskDetails()
          closeDayOverflow()
          if (shortcutsOpen) toggleShortcuts()
          break
      }
    }

    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [
    closeDayOverflow,
    closeTaskDetails,
    closeQuickCreate,
    navigate,
    openQuickCreate,
    setDate,
    setView,
    shortcutsOpen,
    today,
    toggleShortcuts,
  ])

  function handleDragEnd(event: DragEndEvent) {
    setDraggedId(null)
    const item = event.active.data.current?.item
    const targetDay = event.over?.data.current?.day
    if (
      !isCalendarItem(item) ||
      !(targetDay instanceof Date)
    ) {
      return
    }

    const originalStart = parseISO(item.start)
    const movedStart = new Date(targetDay)
    if (!item.allDay) {
      movedStart.setHours(
        originalStart.getHours(),
        originalStart.getMinutes(),
        originalStart.getSeconds(),
        0
      )
    }
    const duration = item.end
      ? parseISO(item.end).getTime() - originalStart.getTime()
      : undefined
    const newStart = item.allDay
      ? dayKey(movedStart)
      : movedStart.toISOString()
    const newEnd =
      duration === undefined
        ? undefined
        : item.allDay
          ? dayKey(new Date(movedStart.getTime() + duration))
          : new Date(movedStart.getTime() + duration).toISOString()

    updateItem(item.id, { start: newStart, end: newEnd })
  }

  return (
    <div className="calendar-shell flex h-full min-h-0 flex-col bg-background text-foreground">
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={(event) => {
          if (event.active.data.current?.item) setDraggedId(String(event.active.id))
        }}
        onDragCancel={() => setDraggedId(null)}
        onDragEnd={handleDragEnd}
      >
        <DragOverlay>
          <ChipGhost />
        </DragOverlay>

        <Header />

        {storageError && (
          <div
            role="alert"
            className="mx-3 mt-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {storageError}
          </div>
        )}

        <TaskEditorDialog
          open={Boolean(
            quickCreate.open
          )}
          onOpenChange={(open) => {
            if (!open) closeQuickCreate()
          }}
          groups={taskGroups}
          defaultDueDate={quickCreate.date ? dayKey(quickCreate.date) : undefined}
          defaultStartTime={quickCreate.start?.toTimeString().slice(0, 5)}
          defaultEndTime={quickCreate.end?.toTimeString().slice(0, 5)}
          defaultAddToCalendar
          onSave={async (values) => {
            if (!user?.id) {
              toast.error('Sign in before creating calendar tasks.')
              return
            }
            try {
              const task = taskFromForm(values)
              await saveTask(user.id, task)
              useCalendarStore.getState().setTask(task)
              closeQuickCreate()
              toast.success('Task added to your calendar.')
            } catch (error) {
              reportError(error)
            }
          }}
        />

        <div className="relative flex min-h-0 flex-1">
          <section
            aria-label="Calendar"
            className={cn(
              'flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background',
              tasksView && !isMobile && 'flex-[1]'
            )}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`${view}-${format(date, 'yyyy-MM-dd')}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="h-full min-h-0"
              >
                {view === 'month' && <MonthGrid />}
                {view === 'week' && <WeekView />}
                {view === 'day' && <DayView />}
                {view === 'four-days' && <FourDayView />}
                {view === 'year' && <YearView />}
                {view === 'schedule' && <AgendaView />}
              </motion.div>
            </AnimatePresence>
          </section>

          {tasksView && <TasksPanel />}
        </div>

        {isMobile && (
          <button
            type="button"
            onClick={() => openQuickCreate(today)}
            aria-label="Create task"
            className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-30 flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-xl transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <Plus className="size-6" />
          </button>
        )}

        {isMobile && dayOverflow.open && dayOverflow.date && (
          <Sheet
            open
            onOpenChange={(open) => {
              if (!open) closeDayOverflow()
            }}
          >
            <SheetContent
              side="bottom"
              className="max-h-[85dvh] overflow-y-auto rounded-t-2xl border-t border-border bg-popover p-0"
            >
              <SheetHeader>
                <SheetTitle>Day agenda</SheetTitle>
              </SheetHeader>
              <DayOverflow date={dayOverflow.date} onClose={closeDayOverflow} />
            </SheetContent>
          </Sheet>
        )}

        <DeleteToast />

        {taskDetailsId && taskDetailsAnchor && (
          <TaskDetails
            id={taskDetailsId}
            anchor={taskDetailsAnchor}
            date={taskDetailsDate ?? undefined}
            onClose={closeTaskDetails}
          />
        )}

        {shortcutsOpen && (
          <ShortcutsDialog open onClose={toggleShortcuts} />
        )}
      </DndContext>
    </div>
  )
}

function FourDayView() {
  const { date, setDate, items, openQuickCreate } = useCalendarStore()
  const days = Array.from({ length: 4 }, (_, index) => addDays(date, index))
  const start = days[0]
  const end = days[3]
  const occurrences = expandItems(items, start, end)

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-border px-3">
        <button
          type="button"
          aria-label="Previous four days"
          onClick={() => setDate(addDays(date, -4))}
          className="rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <ChevronLeft className="size-4" />
        </button>
        <h2 className="text-sm font-medium">
          {format(start, 'MMM d')} – {format(days[3], 'MMM d, yyyy')}
        </h2>
        <button
          type="button"
          aria-label="Next four days"
          onClick={() => setDate(addDays(date, 4))}
          className="rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <ChevronRight className="size-4" />
        </button>
      </div>
      <TimeGrid
        days={days}
        items={occurrences}
        onRangeSelect={(rangeStart, rangeEnd) =>
          openQuickCreate(rangeStart, rangeStart, rangeEnd)
        }
      />
    </div>
  )
}

function isCalendarItem(value: unknown): value is Item {
  if (!value || typeof value !== 'object') return false
  const item = value as Record<string, unknown>
  return (
    typeof item.id === 'string' &&
    typeof item.start === 'string' &&
    typeof item.title === 'string' &&

    typeof item.allDay === 'boolean' &&
    typeof item.color === 'string' &&
    typeof item.calendarId === 'string'
  )
}
