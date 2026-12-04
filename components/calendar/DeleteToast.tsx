'use client'

import { useEffect } from 'react'
import { motion } from 'framer-motion'
import { Trash2 } from 'lucide-react'
import { useCalendarStore } from '@/lib/store'

export function DeleteToast() {
  const { toast, dismissToast, addItem } = useCalendarStore()

  useEffect(() => {
    if (!toast.open) return
    const t = setTimeout(() => dismissToast(), 4000)
    return () => clearTimeout(t)
  }, [toast.open, dismissToast])

  if (!toast.open || !toast.item) return null

  const item = toast.item
  return (
    <div className="fixed bottom-4 left-4 z-50">
      <motion.div
        initial={{ y: 24, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 24, opacity: 0 }}
        transition={{ duration: 0.2 }}
        className="flex items-center gap-3 rounded-lg border border-border bg-popover px-4 py-3 shadow-xl animate-in"
      >
        <Trash2 className="size-5 text-foreground" />
        <span className="text-[13px] text-foreground">
          Task deleted
        </span>
        <button
          onClick={() => {
            addItem(item)
            dismissToast()
          }}
          className="text-[13px] text-primary underline underline-offset-2 hover:text-primary/80"
        >
          Undo
        </button>
      </motion.div>
    </div>
  )
}
