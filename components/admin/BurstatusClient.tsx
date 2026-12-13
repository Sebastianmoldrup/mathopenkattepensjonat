'use client'

// Daily chores view: which cages need what today (bytte / ut / inn /
// opptatt), with free cages collapsed at the bottom. Deliberately
// glanceable -- details live in the booking popup (owner name tap).
// Design + classification rules: docs/features/burstatus-chores.md

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { format, parseISO } from 'date-fns'
import { nb } from 'date-fns/locale'
import {
  AlertTriangle,
  ArrowLeftRight,
  Cat,
  Check,
  Loader2,
  LogIn,
  LogOut,
  Repeat,
} from 'lucide-react'
import {
  adminGetBookingById,
  adminGetCheckinCheckoutByDate,
} from '@/lib/admin/actions'
import type { CheckinCheckoutEntry } from '@/lib/admin/actions'
import {
  buildCageCards,
  cageDisplay,
  cageSortKey,
  osloToday,
  ownerName,
  shiftDay,
} from '@/lib/admin/burstatus'
import type { CageCard, CageKind, Occupant, Role } from '@/lib/admin/burstatus'
import {
  getCageAssignments,
  getUnassignedConfirmed,
} from '@/lib/admin/cageActions'
import type {
  CageAssignment,
  CageSection,
  UnassignedBooking,
} from '@/lib/admin/cageActions'
import { CAGE_SECTION_ORDER, isPhysicalCage } from '@/lib/admin/cageLabels'
import type { AdminBooking } from '@/lib/admin/utils'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { useCloseOnHide } from '@/lib/hooks/useCloseOnHide'
import { BookingDetailDialog } from './BookingDetailDialog'

type CageOption = {
  cage_id: string
  cage_label: string
  cage_section: CageSection
  cage_number: number
}

type Props = {
  initialDate: string
  initialEntries: CheckinCheckoutEntry[]
  initialAssignments: CageAssignment[]
  initialUnassigned: UnassignedBooking[]
  allCages: CageOption[]
}

// ─── UI ───────────────────────────────────────────────────────────────────────

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/

const KIND_META: Record<
  Exclude<CageKind, 'opptatt'>,
  { title: string; hint: string; icon: React.ReactNode; card: string; heading: string }
> = {
  bytte: {
    title: 'Bytte i dag',
    hint: 'Ny gjest samme dag – vask mellom',
    icon: <Repeat className="h-4 w-4" />,
    card: 'border-orange-300 bg-orange-50/60',
    heading: 'text-orange-800',
  },
  ut: {
    title: 'Ut i dag',
    hint: 'Tømmes og vaskes etter henting',
    icon: <LogOut className="h-4 w-4" />,
    card: 'border-blue-300 bg-blue-50/60',
    heading: 'text-blue-800',
  },
  inn: {
    title: 'Inn i dag',
    hint: 'Gjør klart før ankomst',
    icon: <LogIn className="h-4 w-4" />,
    card: 'border-green-300 bg-green-50/60',
    heading: 'text-green-800',
  },
}

const ROLE_BADGE: Record<Exclude<Role, 'stay'>, { label: string; className: string }> = {
  out: { label: 'UT', className: 'bg-blue-600 text-white' },
  in: { label: 'INN', className: 'bg-green-600 text-white' },
  inout: { label: 'INN+UT', className: 'bg-purple-600 text-white' },
}

export default function BurstatusClient({
  initialDate,
  initialEntries,
  initialAssignments,
  initialUnassigned,
  allCages,
}: Props) {
  const router = useRouter()
  const [date, setDate] = useState(initialDate)
  const [entries, setEntries] = useState(initialEntries)
  const [assignments, setAssignments] = useState(initialAssignments)
  const [unassigned, setUnassigned] = useState(initialUnassigned)
  const [isLoading, setIsLoading] = useState(false)
  const [loadError, setLoadError] = useState(false)
  // Each load gets a number; a response is only applied if it's still the
  // latest, so a slow earlier request can't overwrite a newer day.
  const latestRequest = useRef(0)

  // Booking popup -- same component/mode as innsjekk and kalender.
  const [detailBooking, setDetailBooking] = useState<AdminBooking | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [loadingBookingId, setLoadingBookingId] = useState<string | null>(null)

  // Close the popup on navigation -- see lib/hooks/useCloseOnHide.ts
  useCloseOnHide(() => setDetailOpen(false))

  async function loadDay(newDate: string) {
    const requestId = ++latestRequest.current
    setIsLoading(true)
    setLoadError(false)
    try {
      const [newEntries, newAssignments, newUnassigned] = await Promise.all([
        adminGetCheckinCheckoutByDate(newDate),
        getCageAssignments(shiftDay(newDate, -1), shiftDay(newDate, 1)),
        // The warning is a hint, not core data -- keep the old list on failure.
        getUnassignedConfirmed().catch(() => null),
      ])
      if (requestId !== latestRequest.current) return
      setEntries(newEntries)
      setAssignments(newAssignments)
      if (newUnassigned) setUnassigned(newUnassigned)
    } catch (err) {
      if (requestId !== latestRequest.current) return
      console.error('[burstatus] loadDay', err)
      setLoadError(true)
    } finally {
      if (requestId === latestRequest.current) setIsLoading(false)
    }
  }

  // Refetch when the data may have changed elsewhere: when the tab/phone
  // comes back to the foreground (e.g. a cage was assigned in another tab,
  // or the phone was unlocked mid-round), and when returning to this page
  // after navigating away (Next.js keeps the page's state, so it would
  // otherwise show what it had when you left). Skipped on first mount --
  // the server already provided fresh data.
  const loadDayRef = useRef(loadDay)
  const dateRef = useRef(date)
  useLayoutEffect(() => {
    loadDayRef.current = loadDay
    dateRef.current = date
  })
  const hasMounted = useRef(false)
  useEffect(() => {
    if (hasMounted.current) loadDayRef.current(dateRef.current)
    hasMounted.current = true
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        loadDayRef.current(dateRef.current)
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  function handleDateChange(newDate: string) {
    if (!ISO_DATE_RE.test(newDate)) return
    setDate(newDate)
    router.push('/admin/burstatus?dato=' + newDate, { scroll: false })
    loadDay(newDate)
  }

  async function openBookingDetail(bookingId: string) {
    setLoadingBookingId(bookingId)
    const booking = await adminGetBookingById(bookingId)
    setLoadingBookingId(null)
    if (!booking) return
    setDetailBooking(booking)
    setDetailOpen(true)
  }

  function closeBookingDetail(open: boolean) {
    setDetailOpen(open)
    // The dialog can edit/delete the booking -- refetch the day.
    if (!open) loadDay(date)
  }

  const sectionByLabel = new Map(allCages.map((c) => [c.cage_label, c.cage_section]))
  const cards = buildCageCards(date, assignments, entries, sectionByLabel)
  const byKind = (k: CageKind) => cards.filter((c) => c.kind === k)
  const bytte = byKind('bytte')
  const ut = byKind('ut')
  const inn = byKind('inn')
  const opptatt = byKind('opptatt')

  const usedLabels = new Set(cards.map((c) => c.cageLabel))
  // "Uten bur" placeholder slots aren't cages -- never listed as free.
  const ledig = allCages
    .filter(
      (c) =>
        isPhysicalCage(c.cage_label, c.cage_section) &&
        !usedLabels.has(c.cage_label)
    )
    .sort(
      (a, b) =>
        cageSortKey(a.cage_label, a.cage_section) -
          cageSortKey(b.cage_label, b.cage_section) ||
        CAGE_SECTION_ORDER.indexOf(a.cage_section) -
          CAGE_SECTION_ORDER.indexOf(b.cage_section)
    )

  const unassignedToday = unassigned.filter(
    (u) => u.date_from <= date && date <= u.date_to
  )

  const dateLabel = format(parseISO(date), 'EEEE d. MMMM yyyy', { locale: nb })
  const isToday = date === osloToday()

  function renderOwnerButton(o: Occupant) {
    return (
      <button
        type="button"
        onClick={() => openBookingDetail(o.bookingId)}
        disabled={loadingBookingId === o.bookingId}
        key={o.bookingId}
        className="inline-flex items-center gap-1 text-left underline-offset-2 hover:underline disabled:opacity-60"
      >
        {o.owner}
        {loadingBookingId === o.bookingId && (
          <Loader2 className="h-3 w-3 animate-spin" />
        )}
      </button>
    )
  }

  function renderOccupant(o: Occupant) {
    const badge = o.role === 'stay' ? null : ROLE_BADGE[o.role]
    const time =
      o.role === 'in'
        ? o.checkinTime
        : o.role === 'out'
          ? o.checkoutTime
          : o.role === 'inout'
            ? [o.checkinTime, o.checkoutTime].filter(Boolean).join('–') || null
            : null
    const done =
      (o.role === 'in' && o.checkedIn) ||
      (o.role === 'out' && o.checkedOut) ||
      (o.role === 'inout' && o.checkedOut)
    return (
      <div className={cn('space-y-0.5', done && 'opacity-60')}>
        <div className="flex flex-wrap items-center gap-1.5">
          {badge && (
            <span
              className={cn(
                'rounded px-1.5 py-0.5 text-[10px] font-bold',
                badge.className
              )}
            >
              {badge.label}
            </span>
          )}
          <span className="flex items-center gap-1 text-sm font-semibold">
            <Cat className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            {o.cats || '—'}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
          {renderOwnerButton(o)}
          {time && <span>kl. {time}</span>}
          {o.movedFrom && (
            <span className="flex items-center gap-1 font-medium text-foreground">
              <ArrowLeftRight className="h-3 w-3" /> fra {o.movedFrom}
            </span>
          )}
          {o.movedTo && (
            <span className="flex items-center gap-1 font-medium text-foreground">
              <ArrowLeftRight className="h-3 w-3" /> flytter til {o.movedTo}
            </span>
          )}
          {done && (
            <span className="flex items-center gap-0.5 font-medium text-green-700">
              <Check className="h-3 w-3" />
              {o.role === 'in' ? 'sjekket inn' : 'sjekket ut'}
            </span>
          )}
        </div>
      </div>
    )
  }

  function renderEventSection(kind: Exclude<CageKind, 'opptatt'>, list: CageCard[]) {
    if (list.length === 0) return null
    const meta = KIND_META[kind]
    return (
      <section className="space-y-2">
        <div className={cn('flex items-baseline gap-2', meta.heading)}>
          <h2 className="flex items-center gap-1.5 text-sm font-semibold">
            {meta.icon}
            {meta.title} ({list.length})
          </h2>
          <span className="text-xs text-muted-foreground">{meta.hint}</span>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((card) => (
            <div
              key={card.cageLabel}
              className={cn('space-y-2 rounded-lg border p-3', meta.card)}
            >
              <p className="text-base font-bold">{card.display}</p>
              {card.occupants.map((o) => (
                <div key={o.bookingId + o.role}>{renderOccupant(o)}</div>
              ))}
            </div>
          ))}
        </div>
      </section>
    )
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold capitalize">{dateLabel}</h1>
          {isToday && <span className="text-xs text-muted-foreground">I dag</span>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => handleDateChange(shiftDay(date, -1))}
            disabled={isLoading}
            className="rounded-md border border-border/40 px-3 py-1.5 text-xs transition-colors hover:bg-muted/50 disabled:opacity-50"
          >
            ‹ Forrige
          </button>
          <Input
            type="date"
            value={date}
            onChange={(e) => handleDateChange(e.target.value)}
            className="h-8 w-40 text-xs"
          />
          <button
            onClick={() => handleDateChange(osloToday())}
            disabled={isLoading || isToday}
            className="rounded-md border border-border/40 px-3 py-1.5 text-xs transition-colors hover:bg-muted/50 disabled:opacity-50"
          >
            I dag
          </button>
          <button
            onClick={() => handleDateChange(shiftDay(date, 1))}
            disabled={isLoading}
            className="rounded-md border border-border/40 px-3 py-1.5 text-xs transition-colors hover:bg-muted/50 disabled:opacity-50"
          >
            Neste ›
          </button>
        </div>
      </div>

      {isLoading && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Laster...
        </div>
      )}
      {loadError && (
        <p className="text-xs text-destructive">
          Kunne ikke laste data for denne dagen. Prøv igjen.
        </p>
      )}

      {/* Summary */}
      <div className="flex flex-wrap gap-1.5 text-xs">
        {[
          { label: 'Bytte', n: bytte.length, c: 'border-orange-300 bg-orange-50 text-orange-800' },
          { label: 'Ut', n: ut.length, c: 'border-blue-300 bg-blue-50 text-blue-800' },
          { label: 'Inn', n: inn.length, c: 'border-green-300 bg-green-50 text-green-800' },
          { label: 'Opptatt', n: opptatt.length, c: 'border-border bg-card' },
          { label: 'Ledig', n: ledig.length, c: 'border-border bg-muted/40 text-muted-foreground' },
        ].map((s) => (
          <span key={s.label} className={cn('rounded-full border px-2.5 py-1 font-medium', s.c)}>
            {s.label} <span className="font-bold">{s.n}</span>
          </span>
        ))}
      </div>

      {unassignedToday.length > 0 && (
        <div className="space-y-1 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {unassignedToday.length} bekreftet{' '}
            {unassignedToday.length === 1 ? 'booking' : 'bookinger'} uten tildelt bur
          </p>
          <ul className="space-y-0.5 text-xs">
            {unassignedToday.map((u) => (
              <li key={u.booking_id}>
                {u.cat_names} – {ownerName(u.owner_first, u.owner_last)}
                {u.date_from === date && ' (ankommer i dag)'}
              </li>
            ))}
          </ul>
          <Link
            href="/admin/burplassering"
            className="inline-block text-xs font-medium underline underline-offset-2"
          >
            Tildel bur i Burplassering →
          </Link>
        </div>
      )}

      {renderEventSection('bytte', bytte)}
      {renderEventSection('ut', ut)}
      {renderEventSection('inn', inn)}

      {opptatt.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-baseline gap-2">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold">
              <Cat className="h-4 w-4" />
              Opptatt ({opptatt.length})
            </h2>
            <span className="text-xs text-muted-foreground">Mat, vann og kattedo som vanlig</span>
          </div>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {opptatt.map((card) => (
              <div
                key={card.cageLabel}
                className="flex items-start gap-3 rounded-lg border bg-card px-3 py-2"
              >
                <span className="min-w-14 shrink-0 whitespace-nowrap text-sm font-bold">
                  {card.display}
                </span>
                <div className="min-w-0 space-y-1">
                  {card.occupants.map((o) => (
                    <div key={o.bookingId} className="min-w-0">
                      <p className="break-words text-sm font-semibold">{o.cats || '—'}</p>
                      <p className="text-xs text-muted-foreground">
                        {renderOwnerButton(o)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {cards.length === 0 && !isLoading && (
        <div className="rounded-lg border border-border/40 py-10 text-center text-sm text-muted-foreground">
          Ingen katter i bur denne dagen
        </div>
      )}

      {ledig.length > 0 && (
        <details className="group rounded-lg border bg-muted/20">
          <summary className="cursor-pointer select-none px-3 py-2 text-sm font-medium text-muted-foreground">
            Ledig ({ledig.length})
          </summary>
          <div className="flex flex-wrap gap-1.5 px-3 pb-3">
            {ledig.map((c) => (
              <span
                key={c.cage_id}
                className="rounded-md border bg-background px-2 py-1 text-xs"
              >
                {cageDisplay(c.cage_label, c.cage_section)}
              </span>
            ))}
          </div>
        </details>
      )}

      <BookingDetailDialog
        booking={detailBooking}
        open={detailOpen}
        onOpenChange={closeBookingDetail}
        onDeleted={() => closeBookingDetail(false)}
        hideStatusActions
      />
    </div>
  )
}
