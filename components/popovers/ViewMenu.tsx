'use client'

import {
  CalendarDays,
  Clock3,
  Grid2X2,
  LayoutList,
  Table2,
  ChevronDown,
} from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useCalendarStore, type View } from '@/lib/store'

const VIEWS: { id: View; label: string; shortcut: string; icon: typeof CalendarDays }[] = [
  { id: 'day', label: 'Day', shortcut: 'D', icon: Clock3 },
  { id: 'week', label: 'Week', shortcut: 'W', icon: CalendarDays },
  { id: 'month', label: 'Month', shortcut: 'M', icon: Grid2X2 },
  { id: 'year', label: 'Year', shortcut: 'Y', icon: Table2 },
  { id: 'schedule', label: 'Schedule', shortcut: 'A', icon: LayoutList },
  { id: 'four-days', label: '4 days', shortcut: 'X', icon: CalendarDays },
]

export function ViewMenu({ compact = false }: { compact?: boolean }) {
  const { view, setView } = useCalendarStore()
  const currentView = VIEWS.find((option) => option.id === view) ?? VIEWS[2]

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            className={`flex h-11 items-center justify-center gap-2 border border-border text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
              compact ? "w-11" : "min-w-28 px-4"
            }`}
            aria-label={`Current view: ${currentView.label}`}
          >
            {!compact && currentView.label}
            {compact ? <currentView.icon className="size-5" /> : <ChevronDown className="size-4 text-muted-foreground" />}
          </button>
        }
      />
      <DropdownMenuContent align="end" className="w-60">
        {VIEWS.map((option) => (
          <DropdownMenuItem
            key={option.id}
            onClick={() => setView(option.id)}
            aria-current={view === option.id ? 'true' : undefined}
            className="min-h-11 gap-3 px-3"
          >
            <option.icon className="size-5" />
            <span className="flex-1">{option.label}</span>
            <DropdownMenuShortcut>{option.shortcut}</DropdownMenuShortcut>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
