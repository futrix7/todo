'use client'

import { useState } from 'react'
import { Check, ChevronDown, Plus } from 'lucide-react'
import { useCalendarStore } from '@/lib/store'
import type { Item } from '@/lib/storage'
import { dayKey, formatShortTime, isTodayDate, parseISO } from '@/lib/dates'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'
import { useCalendarBreakpoints } from './useCalendarBreakpoints'

export function TasksPanel() {
  const {
    tasksView,
    setTasksView,
    items,
    toggleItem,
    isTaskComplete,
    openQuickCreate,
    openTaskDetails,
    today,
    density,
    setDensity,
  } = useCalendarStore()
  const { isMobile } = useCalendarBreakpoints()
  const [showCompleted, setShowCompleted] = useState(false)

  const tasks = items.filter((item) => !item.summary)
  const taskIsDone = (item: Item) =>
    isTaskComplete(
      item.id,
      item.taskData?.repeat === 'none'
        ? dayKey(parseISO(item.start))
        : dayKey(today)
    )
  const active = tasks.filter((item) => !taskIsDone(item))
  const completed = tasks.filter(taskIsDone)

  function renderTask(item: Item) {
    const start = parseISO(item.start)
    const dateLabel = isTodayDate(start)
      ? 'Today'
      : start.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
    const rectForItem = (element: HTMLElement) => {
      const rect = element.getBoundingClientRect()
      openTaskDetails(item.id, {
        x: rect.left,
        y: rect.top,
        w: rect.width,
        h: rect.height,
      }, item.taskData?.repeat === 'none' ? dayKey(start) : dayKey(today))
    }

    return (
      <div
        key={item.id}
        role="button"
        tabIndex={0}
        onClick={(event) => rectForItem(event.currentTarget)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            rectForItem(event.currentTarget)
          }
        }}
        className="group flex cursor-pointer items-start gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <button
          type="button"
          aria-label={taskIsDone(item) ? `Mark ${item.title} incomplete` : `Mark ${item.title} complete`}
          aria-pressed={taskIsDone(item)}
          onClick={(event) => {
            event.stopPropagation()
            toggleItem(item.id, dayKey(today))
          }}
          className={cn(
            'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border border-muted-foreground text-foreground transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
            taskIsDone(item) && 'border-primary bg-primary text-primary-foreground'
          )}
        >
          {taskIsDone(item) && <Check className="size-3" />}
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-sm">
            <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
            <span className={cn('truncate', taskIsDone(item) && 'text-muted-foreground line-through')}>
              {item.title}
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {item.allDay ? 'All day' : `${dateLabel} · ${formatShortTime(start)}`}
          </p>
        </div>
      </div>
    )
  }

  const taskList = (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
      <button
        type="button"
        onClick={() => openQuickCreate(today)}
        className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-border px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <Plus className="size-4" />
        Add a task
      </button>
      {active.length ? (
        <div className="space-y-1">{active.map(renderTask)}</div>
      ) : (
        <p className="px-2 py-5 text-center text-sm text-muted-foreground">
          No pending tasks
        </p>
      )}
      <button
        type="button"
        onClick={() => setShowCompleted((current) => !current)}
        aria-expanded={showCompleted}
        className="flex min-h-11 items-center justify-between rounded-lg border-t border-border px-2 py-3 text-left text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <span>Completed ({completed.length})</span>
        <ChevronDown
          className={cn('size-4 transition-transform duration-200', showCompleted && 'rotate-180')}
        />
      </button>
      {showCompleted && (
        <div className="space-y-1">{completed.map(renderTask)}</div>
      )}
    </div>
  )

  if (isMobile) {
    return (
      <Sheet
        open={tasksView}
        onOpenChange={(open) => {
          if (!open) setTasksView(false)
        }}
      >
        <SheetContent
          side="bottom"
          className="max-h-[90dvh] rounded-t-2xl border-t border-border bg-popover p-0"
        >
          <SheetHeader>
            <SheetTitle>Tasks</SheetTitle>
          </SheetHeader>
          {taskList}
        </SheetContent>
      </Sheet>
    )
  }

  return (
    <aside className="flex min-h-0 w-[360px] shrink-0 flex-col overflow-hidden rounded-2xl border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <h2 className="text-sm font-semibold">Tasks</h2>
        <button
          type="button"
          onClick={() => setDensity(density === 'default' ? 'compact' : 'default')}
          className="rounded-lg px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          aria-label="Toggle calendar density"
        >
          {density === 'default' ? 'Comfortable' : 'Compact'}
        </button>
      </div>
      {taskList}
    </aside>
  )
}
