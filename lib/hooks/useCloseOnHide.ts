'use client'

import { useLayoutEffect, useRef } from 'react'

/**
 * Runs `close` when this component is hidden by a navigation.
 *
 * With `cacheComponents: true` (next.config.ts), Next.js doesn't unmount a
 * page you navigate away from -- it hides it with React's <Activity>
 * (display: none) and keeps its state for when you come back. Dialogs and
 * sheets are portalled to <body>, OUTSIDE the hidden page, so an open one
 * stays visible on top of the next page and is still open on return.
 * Verified in the browser on /admin/burstatus, 2026-12-13.
 *
 * Activity runs layout-effect cleanups when it hides a subtree, so closing
 * here resets the open state before the page is hidden -- the pattern from
 * the Next.js "Preserving UI state" guide. Other state (selected date,
 * filters, search) is untouched and still preserved.
 *
 * Pass a function that only calls state setters, e.g.
 *   useCloseOnHide(() => { setDetailOpen(false); setPending(null) })
 */
export function useCloseOnHide(close: () => void) {
  const closeRef = useRef(close)
  useLayoutEffect(() => {
    closeRef.current = close
  })
  useLayoutEffect(() => {
    const ref = closeRef
    return () => ref.current()
  }, [])
}
