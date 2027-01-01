'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { adminCountTodayCancellations } from '@/lib/admin/cancellationActions'

// Badge count for "Avbestillinger" in the admin menus. Refetched on every
// navigation; the desktop sidebar, mobile "Mer" button and mobile sheet all
// use this, so concurrent calls share one request (reused for a few seconds).
let inflight: { at: number; promise: Promise<number> } | null = null
const REUSE_MS = 5_000

function fetchCount(): Promise<number> {
  const now = Date.now()
  if (inflight && now - inflight.at < REUSE_MS) return inflight.promise
  const promise = adminCountTodayCancellations().catch(() => 0)
  inflight = { at: now, promise }
  return promise
}

export function useTodayCancellationCount(): number {
  const pathname = usePathname()
  const [count, setCount] = useState(0)
  useEffect(() => {
    let active = true
    fetchCount().then((n) => {
      if (active) setCount(n)
    })
    return () => {
      active = false
    }
  }, [pathname])
  return count
}
