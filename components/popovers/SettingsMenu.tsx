'use client'

import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useCalendarStore } from '@/lib/store'
import { Settings } from 'lucide-react'
import { useRouter } from 'next/navigation'

export function SettingsMenu() {
  const router = useRouter()
  const {
    density,
    setDensity,
    firstDayOfWeek,
    setFirstDayOfWeek,
    toggleShortcuts,
    settingsOpen,
    setSettingsOpen,
  } = useCalendarStore()

  return (
    <DropdownMenu open={settingsOpen} onOpenChange={setSettingsOpen}>
      <DropdownMenuTrigger
        render={
          <button
            type="button"
            className="flex size-10 items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            aria-label="Settings"
          >
            <Settings className="size-5" />
          </button>
        }
      />
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuItem onClick={() => router.push('/profile/settings')}>
          Preferences
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={() =>
            setDensity(density === 'default' ? 'compact' : 'default')
          }
        >
          Density: {density === 'default' ? 'Comfortable' : 'Compact'}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setFirstDayOfWeek(0)}>
          Week starts Sunday {firstDayOfWeek === 0 ? '(selected)' : ''}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setFirstDayOfWeek(1)}>
          Week starts Monday {firstDayOfWeek === 1 ? '(selected)' : ''}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => window.print()}>
          Print calendar
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={toggleShortcuts}>
          Keyboard shortcuts
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
