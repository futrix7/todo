'use client'

import Link from 'next/link'
import {
  CalendarDays,
  CheckSquare,
  Compass,
  FileText,
  Flame,
  LayoutDashboard,
  Settings,
  Sparkles,
  Users,
  Grid3X3,
} from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

const APPS = [
  { icon: LayoutDashboard, label: 'Workspace', href: '/works' },
  { icon: CheckSquare, label: 'Tasks', href: '/tasks' },
  { icon: CalendarDays, label: 'Calendar', href: '/calendar' },
  { icon: Flame, label: 'Habits', href: '/habits' },
  { icon: FileText, label: 'Days', href: '/days' },
  { icon: Users, label: 'Friends', href: '/friends' },
  { icon: Compass, label: 'Explore', href: '/profile/help' },
  { icon: Sparkles, label: 'Insights', href: '/streak' },
  { icon: Settings, label: 'Settings', href: '/profile/settings' },
]

export function AppsGrid() {
  return (
    <Popover>
      <PopoverTrigger
        render={
          <button
            type="button"
            className="flex size-10 items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            aria-label="Workspace apps"
          >
            <Grid3X3 className="size-5" />
          </button>
        }
      />
      <PopoverContent
        align="end"
        className="w-64 rounded-xl border border-border bg-popover p-3 shadow-xl"
      >
        <p className="mb-2 px-1 text-xs font-medium text-muted-foreground">
          Workspace
        </p>
        <div className="grid grid-cols-3 gap-1">
          {APPS.map(({ icon: Icon, label, href }) => (
            <Link
              key={label}
              href={href}
              className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-xl px-2 py-3 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <Icon className="size-6 text-primary" />
              <span>{label}</span>
            </Link>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}
