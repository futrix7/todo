'use client'

import { useSyncExternalStore } from 'react'

const MOBILE_QUERY = '(max-width: 639px)'
const TABLET_QUERY = '(min-width: 640px) and (max-width: 1023px)'

function subscribe(query: string, callback: () => void) {
  const mediaQuery = window.matchMedia(query)
  mediaQuery.addEventListener('change', callback)
  return () => mediaQuery.removeEventListener('change', callback)
}

function getMobileSnapshot() {
  return window.matchMedia(MOBILE_QUERY).matches
}

function getTabletSnapshot() {
  return window.matchMedia(TABLET_QUERY).matches
}

export function useCalendarBreakpoints() {
  const isMobile = useSyncExternalStore(
    (callback) => subscribe(MOBILE_QUERY, callback),
    getMobileSnapshot,
    () => false
  )
  const isTablet = useSyncExternalStore(
    (callback) => subscribe(TABLET_QUERY, callback),
    getTabletSnapshot,
    () => false
  )

  return { isMobile, isTablet }
}
