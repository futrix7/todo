'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import {
  CheckCircle2,
  Edit,
  MoreVertical,
  Trash2,
  X,
} from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useCalendarStore } from '@/lib/store'
import { format, formatShortTime, parseISO } from '@/lib/dates'
import type { Item } from '@/lib/storage'
import {
  TaskEditorDialog,
  taskFromForm,
} from '@/components/task-editor-dialog'
import { useAuth } from '@/lib/auth'
import { useSupabaseDataStatus } from '@/components/supabase-data-provider'
import { loadTaskGroups, saveTask } from '@/lib/supabase/task-data'
import { saveSimpleTask } from '@/lib/supabase/simple-task-data'
import {
  simpleTaskFromTask,
  simpleTaskToCalendarItem,
} from '@/lib/calendar-tasks'
import type { TaskGroup } from '@/lib/types'

interface TaskDetailsProps {
  id: string
  anchor: { x: number; y: number; w: number; h: number }
  date?: string
  onClose: () => void
}

export function TaskDetails({ id, anchor, date, onClose }: TaskDetailsProps) {
  const { itemById, addItem, toggleItem, removeItem, isTaskComplete } = useCalendarStore()
  const { user } = useAuth()
  const { reportError } = useSupabaseDataStatus()
  const [editorOpen, setEditorOpen] = useState(false)
  const [loadedTaskGroups, setLoadedTaskGroups] = useState<{
    userId: string
    groups: TaskGroup[]
  } | null>(null)
  const taskGroups =
    loadedTaskGroups && user?.id && loadedTaskGroups.userId === user.id
      ? loadedTaskGroups.groups
      : []
  const foundItem = itemById(id)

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

  if (!foundItem) return null
  const item: Item = foundItem
  const taskDone = isTaskComplete(
    item.id,
    date ?? item.taskData?.dueDate ?? item.taskData?.createdAt ?? ''
  )

  const start = parseISO(item.start)
  const dateLabel = format(start, 'EEE, MMM d, yyyy')
  const dateTimeLine = item.allDay
    ? `All day · ${dateLabel}`
    : `${dateLabel} · ${formatShortTime(start)}`
  function closeDetails() {
    onClose()
  }

  function handleDelete() {
    closeDetails()
    removeItem(item.id)
  }

  function handleDuplicate() {
    if (item.simpleTaskData) {
      const timestamp = new Date().toISOString()
      addItem(
        simpleTaskToCalendarItem({
          ...item.simpleTaskData,
          id: crypto.randomUUID(),
          title: `${item.title} (copy)`,
          createdAt: timestamp,
          updatedAt: timestamp,
        })
      )
      closeDetails()
      return
    }
    const newId = crypto.randomUUID()
    addItem({
      ...item,
      id: newId,
      title: `${item.title} (copy)`,
      taskData: item.taskData
        ? {
            ...item.taskData,
            id: newId,
            title: `${item.title} (copy)`,
            createdAt: new Date().toISOString().slice(0, 10),
          }
        : undefined,
    })
    closeDetails()
  }

  return (
    <>
      <div
        style={{
          position: 'fixed',
          left: anchor.x,
          top: anchor.y,
          width: Math.max(anchor.w, 1),
          height: Math.max(anchor.h, 1),
        }}
        aria-hidden="true"
      >
        <Popover open onOpenChange={(open) => !open && closeDetails()}>
          <PopoverTrigger
            nativeButton={false}
            render={
              <span
                className="absolute inset-0"
                aria-hidden="true"
              />
            }
          />
          <PopoverContent
            side="bottom"
            sideOffset={8}
            className="w-80 max-w-[calc(100vw-1.5rem)] rounded-xl border border-border bg-popover p-4 text-popover-foreground shadow-xl"
          >
            <div className="mb-1 flex min-w-0 items-center gap-2">
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: item.color }}
              />
              <h2 className="min-w-0 flex-1 truncate text-lg font-semibold">
                {item.title}
              </h2>
            </div>
            <p className="mb-3 text-sm text-muted-foreground">{dateTimeLine}</p>
            {item.description && (
              <p className="mb-3 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
                {item.description}
              </p>
            )}
            <div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground">
              <span
                className="size-2 shrink-0 rounded-full"
                style={{ backgroundColor: item.color }}
              />
              <span>Task</span>
              {item.repeat && <span>· Repeats {item.repeat.freq}</span>}
            </div>
            <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-3">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setEditorOpen(true)}
                  aria-label="Edit task"
                  className="flex size-9 items-center justify-center rounded-lg text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <Edit className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  aria-label="Delete task"
                  className="flex size-9 items-center justify-center rounded-lg text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <Trash2 className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    toggleItem(
                      item.id,
                      date ?? item.taskData?.dueDate ?? item.taskData?.createdAt
                    )
                  }
                  aria-label={taskDone ? 'Mark task incomplete' : 'Mark task complete'}
                  aria-pressed={taskDone}
                  className="flex size-9 items-center justify-center rounded-lg text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <CheckCircle2 className="size-4" />
                </button>
              </div>
              <div className="flex items-center gap-1">
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <button
                        type="button"
                        aria-label="More task actions"
                        className="flex size-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      >
                        <MoreVertical className="size-4" />
                      </button>
                    }
                  />
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={handleDuplicate}>
                      Duplicate
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setEditorOpen(true)}>
                      Edit details
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                <button
                  type="button"
                  onClick={closeDetails}
                  aria-label="Close details"
                  className="flex size-9 items-center justify-center rounded-lg text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>
          </PopoverContent>
        </Popover>
      </div>

      {editorOpen && item.taskData && (
        <TaskEditorDialog
          open
          onOpenChange={setEditorOpen}
          task={item.taskData}
          groups={taskGroups}
          onSave={async (values) => {
            if (!user?.id) {
              toast.error('Sign in before editing calendar tasks.')
              return
            }
            try {
              const task = taskFromForm(values, item.taskData)
              if (item.simpleTaskData) {
                const simpleTask = simpleTaskFromTask(
                  task,
                  item.simpleTaskData
                )
                await saveSimpleTask(user.id, simpleTask)
                useCalendarStore.getState().setSimpleTask(simpleTask)
              } else {
                await saveTask(user.id, task)
                useCalendarStore.getState().setTask(task)
              }
              setEditorOpen(false)
              toast.success('Task updated.')
            } catch (error) {
              reportError(error)
            }
          }}
        />
      )}

    </>
  )
}
