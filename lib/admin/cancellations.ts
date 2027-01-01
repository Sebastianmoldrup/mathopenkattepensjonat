import { osloToday } from './burstatus'

// Pure helpers for the daily cancellations view (no server/client deps).

export interface CancellationListEntry {
  id: string
  date_from: string
  date_to: string
  created_at: string
  /** NULL for cancellations made before migration 019 (date unknown). */
  cancelled_at: string | null
  cancelled_by: string | null
  price: number | null
  cancellation_fee: number | null
  owner_first: string | null
  owner_last: string | null
  owner_email: string
  cat_names: string | null
  cage_labels: string[]
  waitlist_overlap: number
}

export function isCancelledToday(
  e: Pick<CancellationListEntry, 'cancelled_at'>,
  now: Date = new Date()
): boolean {
  return !!e.cancelled_at && osloToday(new Date(e.cancelled_at)) === osloToday(now)
}

/** Stay hasn't ended yet, so the cancellation actually freed a spot. */
export function isUpcomingStay(
  e: Pick<CancellationListEntry, 'date_to'>,
  now: Date = new Date()
): boolean {
  return e.date_to >= osloToday(now)
}

/** Newest cancellation first; unknown dates last, then newest booking. */
export function compareCancellations(
  a: CancellationListEntry,
  b: CancellationListEntry
): number {
  if (a.cancelled_at && b.cancelled_at) {
    return b.cancelled_at.localeCompare(a.cancelled_at) || b.created_at.localeCompare(a.created_at)
  }
  if (a.cancelled_at) return -1
  if (b.cancelled_at) return 1
  return b.created_at.localeCompare(a.created_at)
}

export interface CancellationDayGroup {
  /** Oslo date "YYYY-MM-DD", or null for cancellations with unknown date. */
  key: string | null
  label: string
  entries: CancellationListEntry[]
}

const WEEKDAY_DATE = new Intl.DateTimeFormat('nb-NO', {
  timeZone: 'UTC',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
})
const WEEKDAY_DATE_YEAR = new Intl.DateTimeFormat('nb-NO', {
  timeZone: 'UTC',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

/** Shift an Oslo date key by whole days (pure calendar math, DST-safe). */
function shiftKey(key: string, days: number): string {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

/** "I dag", "I går", "Mandag 28. desember", or with year if not this year. */
export function dayLabel(key: string, now: Date = new Date()): string {
  const today = osloToday(now)
  if (key === today) return 'I dag'
  if (key === shiftKey(today, -1)) return 'I går'
  const [y, m, d] = key.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  const fmt = key.slice(0, 4) === today.slice(0, 4) ? WEEKDAY_DATE : WEEKDAY_DATE_YEAR
  const label = fmt.format(date)
  return label.charAt(0).toUpperCase() + label.slice(1)
}

/** Groups by the Oslo day of cancellation, newest day first (and newest
 * first within a day). Unknown dates form one last group. Only days that
 * have cancellations get a group. */
export function groupCancellationsByDay(
  entries: CancellationListEntry[],
  now: Date = new Date()
): CancellationDayGroup[] {
  const groups: CancellationDayGroup[] = []
  const byKey = new Map<string | null, CancellationDayGroup>()
  for (const e of [...entries].sort(compareCancellations)) {
    const key = e.cancelled_at ? osloToday(new Date(e.cancelled_at)) : null
    let group = byKey.get(key)
    if (!group) {
      group = { key, label: key ? dayLabel(key, now) : 'Dato ukjent', entries: [] }
      byKey.set(key, group)
      groups.push(group)
    }
    group.entries.push(e)
  }
  return groups
}

const OSLO_TIME = new Intl.DateTimeFormat('nb-NO', {
  timeZone: 'Europe/Oslo',
  hour: '2-digit',
  minute: '2-digit',
})

/** "kl. 09:32" -- used in rows, where the day is already in the group header. */
export function formatCancelledTime(cancelledAt: string | null): string {
  return cancelledAt ? `kl. ${OSLO_TIME.format(new Date(cancelledAt))}` : ''
}

/** "12.01.2027" from "2027-01-12". */
export function formatDay(s: string): string {
  const [y, m, d] = s.split('-')
  return `${d}.${m}.${y}`
}
