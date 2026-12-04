'use client'

import { X } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogClose } from '@/components/ui/dialog'

const SHORTCUTS: [string, string][] = [
  ['T', 'Today'],
  ['J / N', 'Next month'],
  ['K / P', 'Previous month'],
  ['M', 'Month view'],
  ['W', 'Week view'],
  ['D', 'Day view'],
  ['Y', 'Year view'],
  ['A', 'Schedule view'],
  ['C', 'Create task'],
  ['Esc', 'Close layer'],
]

export function ShortcutsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent className="max-w-md p-6 rounded-[28px] bg-card text-foreground shadow-[0_24px_48px_rgba(0,0,0,0.6)] outline-none">
        <DialogHeader>
          <DialogTitle className="text-[20px] font-medium">Keyboard shortcuts</DialogTitle>
        </DialogHeader>
        <DialogDescription className="mt-4">
          <div className="grid grid-cols-2 gap-4">
            {SHORTCUTS.map(([key, label]) => (
              <div key={label} className="flex gap-3 items-start">
                <span className="flex-shrink-0 rounded border border-border px-1.5 py-0.5 text-[11px] text-muted-foreground">{key}</span>
                <span className="text-[13px] text-muted-foreground">{label}</span>
              </div>
            ))}
          </div>
        </DialogDescription>
        <DialogFooter>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-md text-[13px] text-muted-foreground hover:bg-white/[0.05] transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-offset-1"
          >
            Done
          </button>
        </DialogFooter>
        <DialogClose>
          <X className="size-5" />
        </DialogClose>
      </DialogContent>
    </Dialog>
  )
}
