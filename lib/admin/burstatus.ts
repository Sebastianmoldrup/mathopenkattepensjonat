// Pure classification for /admin/burstatus (no React, no server calls) --
// kept separate from the component so it can be tested in isolation.
// Rules: docs/features/burstatus-chores.md

import { addDays, parseISO } from 'date-fns'
import type { CheckinCheckoutEntry } from './actions'
import type { CageAssignment, CageSection } from './cageActions'
import { globalCageNumber, toGlobalCageLabel } from './cageLabels'

export type Segment = {
  bookingId: string
  cageLabel: string
  section: CageSection | null
  dateFrom: string
  dateTo: string
  owner: string
  cats: string
}

export type Role = 'in' | 'out' | 'inout' | 'stay'

export type Occupant = {
  bookingId: string
  role: Role
  owner: string
  cats: string
  /** Other cage label when this in/out is a mid-stay move, not an arrival/departure. */
  movedFrom: string | null
  movedTo: string | null
  checkinTime: string | null
  checkoutTime: string | null
  checkedIn: boolean
  checkedOut: boolean
}

export type CageKind = 'bytte' | 'ut' | 'inn' | 'opptatt'

export type CageCard = {
  cageLabel: string
  display: string
  sortKey: number
  kind: CageKind
  occupants: Occupant[]
}

export function localStr(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return y + '-' + m + '-' + day
}

/** Today's date (YYYY-MM-DD) in Norwegian time, wherever the code runs --
 * the server (Vercel) runs in UTC, so a plain `new Date()` there is still
 * "yesterday" between 00:00 and 01:00/02:00 Oslo time. 'sv-SE' formats as
 * YYYY-MM-DD. */
export function osloToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Oslo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

export function shiftDay(date: string, days: number): string {
  return localStr(addDays(parseISO(date), days))
}

export function ownerName(first: string | null, last: string | null): string {
  return [first, last].filter(Boolean).join(' ') || '—'
}

export function cageDisplay(label: string, section: CageSection | null): string {
  return toGlobalCageLabel(label, section)
}

export function cageSortKey(label: string, section: CageSection | null): number {
  const n = globalCageNumber(label, section)
  // Unknown labels sort after every real cage.
  return n ?? 10_000
}

/**
 * Builds one card per cage that has someone in it on `date`.
 *
 * Segments come from two sources and are merged:
 *  - cage assignments (confirmed bookings only)
 *  - the day's checkin/checkout entries, which also cover bookings already
 *    marked `completed` -- so a cage emptied at checkout still shows under
 *    "Ut i dag" (it still needs cleaning) after admin completes the booking.
 */
export function buildCageCards(
  date: string,
  assignments: CageAssignment[],
  entries: CheckinCheckoutEntry[],
  sectionByLabel: Map<string, CageSection>
): CageCard[] {
  const segments = new Map<string, Segment>()
  const addSegment = (s: Segment) => {
    const key = `${s.bookingId}|${s.cageLabel}|${s.dateFrom}|${s.dateTo}`
    if (!segments.has(key)) segments.set(key, s)
  }

  for (const a of assignments) {
    addSegment({
      bookingId: a.booking_id,
      cageLabel: a.cage_label,
      section: a.cage_section,
      dateFrom: a.date_from,
      dateTo: a.date_to,
      owner: ownerName(a.owner_first, a.owner_last),
      cats: a.cat_names ?? '',
    })
  }
  for (const e of entries) {
    for (const ca of e.cage_assignments ?? []) {
      addSegment({
        bookingId: e.booking_id,
        cageLabel: ca.cage_label,
        section: sectionByLabel.get(ca.cage_label) ?? null,
        dateFrom: ca.date_from,
        dateTo: ca.date_to,
        owner: ownerName(e.owner_first, e.owner_last),
        cats: e.cat_names ?? '',
      })
    }
  }

  const all = Array.from(segments.values())
  const prevDay = shiftDay(date, -1)
  const nextDay = shiftDay(date, 1)

  const checkinEntry = new Map<string, CheckinCheckoutEntry>()
  const checkoutEntry = new Map<string, CheckinCheckoutEntry>()
  for (const e of entries) {
    if (e.event_type === 'checkin') checkinEntry.set(e.booking_id, e)
    else checkoutEntry.set(e.booking_id, e)
  }

  const byCage = new Map<string, { section: CageSection | null; occ: Occupant[] }>()

  for (const s of all) {
    if (!(s.dateFrom <= date && date <= s.dateTo)) continue

    const starts = s.dateFrom === date
    const ends = s.dateTo === date
    const role: Role =
      starts && ends ? 'inout' : starts ? 'in' : ends ? 'out' : 'stay'

    // A start/end is a mid-stay move (not an arrival/departure) when the
    // same booking has an adjoining segment in a different cage.
    const from = starts
      ? all.find(
          (o) =>
            o.bookingId === s.bookingId &&
            o.cageLabel !== s.cageLabel &&
            o.dateFrom < s.dateFrom &&
            o.dateTo >= prevDay
        )
      : undefined
    const to = ends
      ? all.find(
          (o) =>
            o.bookingId === s.bookingId &&
            o.cageLabel !== s.cageLabel &&
            o.dateFrom > s.dateFrom &&
            o.dateFrom <= nextDay
        )
      : undefined

    const ci = checkinEntry.get(s.bookingId)
    const co = checkoutEntry.get(s.bookingId)

    const occupant: Occupant = {
      bookingId: s.bookingId,
      role,
      owner: s.owner,
      cats: s.cats,
      movedFrom: from ? cageDisplay(from.cageLabel, from.section) : null,
      movedTo: to ? cageDisplay(to.cageLabel, to.section) : null,
      checkinTime: starts && !from ? (ci?.checkin_time ?? null) : null,
      checkoutTime: ends && !to ? (co?.checkout_time ?? null) : null,
      checkedIn: starts && !from ? !!ci?.is_checked_in : false,
      checkedOut: ends && !to ? !!co?.is_checked_out : false,
    }

    const bucket = byCage.get(s.cageLabel) ?? { section: s.section, occ: [] }
    // Don't list the same booking twice in one cage (e.g. a segment present
    // in both sources with slightly different dates).
    if (!bucket.occ.some((o) => o.bookingId === s.bookingId && o.role === role)) {
      bucket.occ.push(occupant)
    }
    byCage.set(s.cageLabel, bucket)
  }

  const ROLE_ORDER: Record<Role, number> = { out: 0, inout: 1, in: 2, stay: 3 }
  const cards: CageCard[] = []

  for (const [cageLabel, { section, occ }] of byCage) {
    const leaving = occ.filter((o) => o.role === 'out' || o.role === 'inout')
    const arriving = occ.filter((o) => o.role === 'in' || o.role === 'inout')
    const isSwap = leaving.some((l) =>
      arriving.some((a) => a.bookingId !== l.bookingId)
    )
    const kind: CageKind = isSwap
      ? 'bytte'
      : leaving.length > 0
        ? 'ut'
        : arriving.length > 0
          ? 'inn'
          : 'opptatt'

    cards.push({
      cageLabel,
      display: cageDisplay(cageLabel, section),
      sortKey: cageSortKey(cageLabel, section),
      kind,
      occupants: [...occ].sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role]),
    })
  }

  return cards.sort(
    (a, b) => a.sortKey - b.sortKey || a.cageLabel.localeCompare(b.cageLabel)
  )
}
