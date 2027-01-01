'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Loader2, Trash2, Users } from 'lucide-react'
import { adminGetBookingById } from '@/lib/admin/actions'
import { adminHideCancellations } from '@/lib/admin/cancellationActions'
import {
  formatCancelledTime,
  formatDay,
  groupCancellationsByDay,
  isCancelledToday,
  isUpcomingStay,
  type CancellationListEntry,
} from '@/lib/admin/cancellations'
import { toGlobalCageLabel } from '@/lib/admin/cageLabels'
import type { AdminBooking } from '@/lib/admin/utils'
import { useCloseOnHide } from '@/lib/hooks/useCloseOnHide'
import { BookingDetailDialog } from './BookingDetailDialog'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

// Cancellations feed -- docs/features/avbestillinger-daily.md. Grouped by
// the day the booking was cancelled (Oslo time), newest first.
// The previous fee-tracking UI (mark paid, reminder email, edit fee) was
// removed from this page on 2026-12-14; it lives in git history at 91d64e9
// (components/admin/AvbestillingerContent.tsx) and its server actions are
// still in lib/admin/actions.ts.

function kr(n: number) {
  return `${n.toLocaleString('nb-NO')} kr`
}

function ownerName(e: CancellationListEntry) {
  return `${e.owner_first ?? ''} ${e.owner_last ?? ''}`.trim() || e.owner_email
}

export function AvbestillingerContent({
  entries,
  loadError,
}: {
  entries: CancellationListEntry[]
  loadError: string | null
}) {
  const router = useRouter()
  const [detailBooking, setDetailBooking] = useState<AdminBooking | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [loadingId, setLoadingId] = useState<string | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null)
  const [isPending, startTransition] = useTransition()

  useCloseOnHide(() => {
    setDetailOpen(false)
    setConfirmOpen(false)
  })

  const now = new Date()
  const groups = groupCancellationsByDay(entries, now)
  const todayCount = entries.filter((e) => isCancelledToday(e, now)).length
  // "Fjern eldre" hides everything not cancelled today (incl. unknown dates).
  const earlier = entries.filter((e) => !isCancelledToday(e, now))
  const upcomingCount = entries.filter((e) => isUpcomingStay(e, now)).length

  async function openDetail(id: string) {
    setLoadingId(id)
    const booking = await adminGetBookingById(id)
    setLoadingId(null)
    if (!booking) {
      setMessage({ text: 'Fant ikke bookingen.', ok: false })
      return
    }
    setDetailBooking(booking)
    setDetailOpen(true)
  }

  function handleDetailOpenChange(open: boolean) {
    setDetailOpen(open)
    if (!open) router.refresh()
  }

  function handleHideEarlier() {
    const ids = earlier.map((e) => e.id)
    setMessage(null)
    startTransition(async () => {
      const result = await adminHideCancellations(ids)
      setConfirmOpen(false)
      if (result.success) {
        setMessage({
          text: `${result.hidden ?? ids.length} avbestillinger fjernet fra listen.`,
          ok: true,
        })
        router.refresh()
      } else {
        setMessage({ text: result.error ?? 'Noe gikk galt.', ok: false })
      }
    })
  }

  function renderRow(e: CancellationListEntry) {
    const upcoming = isUpcomingStay(e, now)
    const cages = e.cage_labels.map((l) => toGlobalCageLabel(l))
    return (
      <li key={e.id} className="space-y-1.5 px-4 py-3">
        <div className="flex items-start justify-between gap-3">
          <button
            type="button"
            onClick={() => openDetail(e.id)}
            disabled={loadingId !== null}
            className="inline-flex min-w-0 items-center gap-1.5 text-left text-sm font-medium text-primary underline-offset-2 hover:underline disabled:opacity-60"
          >
            <span className="truncate">{ownerName(e)}</span>
            {loadingId === e.id && <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />}
          </button>
          <span
            className={cn(
              'shrink-0 text-xs tabular-nums',
              e.cancelled_at ? 'text-muted-foreground' : 'italic text-muted-foreground/70'
            )}
          >
            {formatCancelledTime(e.cancelled_at)}
          </span>
        </div>

        <p className="text-sm text-muted-foreground">
          {e.cat_names ?? '—'}
          <span className="mx-1.5">·</span>
          {cages.length > 0 ? cages.join(', ') : 'Ingen bur'}
          {e.price != null && (
            <>
              <span className="mx-1.5">·</span>
              <span className="tabular-nums">{kr(e.price)}</span>
            </>
          )}
          {e.cancellation_fee != null && e.cancellation_fee > 0 && (
            <>
              <span className="mx-1.5">·</span>
              <span className="tabular-nums text-foreground">
                Gebyr {kr(e.cancellation_fee)}
              </span>
            </>
          )}
        </p>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="tabular-nums text-foreground">
            {formatDay(e.date_from)} – {formatDay(e.date_to)}
          </span>
          <span
            className={cn(
              'rounded-full border px-2 py-0.5',
              upcoming
                ? 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-300'
                : 'bg-muted/40 text-muted-foreground'
            )}
          >
            {upcoming ? 'Kommende' : 'Passert'}
          </span>
          <span className="rounded-full border bg-muted/40 px-2 py-0.5 text-muted-foreground">
            {e.cancelled_by === 'admin' ? 'Avlyst av oss' : 'Avbestilt av kunde'}
          </span>
          {upcoming && e.waitlist_overlap > 0 && (
            <Link
              href="/admin/bookinger"
              title="Det finnes ventelistebookinger med overlappende datoer. Sjekk om noen kan få den ledige plassen."
              className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 font-medium text-amber-800 hover:bg-amber-100 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300"
            >
              <Users className="h-3 w-3" />
              Venteliste i perioden
            </Link>
          )}
        </div>
      </li>
    )
  }

  if (loadError) {
    return (
      <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-6 text-sm text-destructive">
        {loadError}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border bg-card p-4">
          <p className={cn('text-xl font-bold', todayCount > 0 && 'text-red-600')}>
            {todayCount}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">Avbestilt i dag</p>
        </div>
        <div className="rounded-xl border bg-card p-4">
          <p className="text-xl font-bold">{upcomingCount}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Frigjort plass (kommende opphold)
          </p>
        </div>
      </div>

      {message && (
        <p
          className={cn(
            'rounded-md px-3 py-2 text-sm',
            message.ok ? 'bg-green-50 text-green-700' : 'bg-destructive/10 text-destructive'
          )}
        >
          {message.text}
        </p>
      )}

      {earlier.length > 0 && (
        <div className="flex justify-end">
          <Button
            size="sm"
            variant="outline"
            className="h-8 gap-1.5 text-xs text-destructive hover:text-destructive"
            onClick={() => setConfirmOpen(true)}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Fjern eldre enn i dag ({earlier.length})
          </Button>
        </div>
      )}

      {groups.length === 0 ? (
        <p className="rounded-xl border bg-card px-4 py-6 text-center text-sm text-muted-foreground">
          Ingen avbestillinger
        </p>
      ) : (
        groups.map((g) => (
          <section key={g.key ?? 'unknown'} className="space-y-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              {g.label}
              <span className="rounded-full bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                {g.entries.length}
              </span>
            </h2>
            <ul className="divide-y overflow-hidden rounded-xl border bg-card">
              {g.entries.map(renderRow)}
            </ul>
          </section>
        ))
      )}

      <Dialog open={confirmOpen} onOpenChange={(o) => !isPending && setConfirmOpen(o)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Fjerne {earlier.length} eldre avbestillinger?</DialogTitle>
            <DialogDescription>
              De fjernes fra denne listen. Kunden får ingen melding, og
              bookinghistorikken deres påvirkes ikke. Dagens avbestillinger
              beholdes.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setConfirmOpen(false)} disabled={isPending}>
              Avbryt
            </Button>
            <Button variant="destructive" onClick={handleHideEarlier} disabled={isPending}>
              {isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              Fjern
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <BookingDetailDialog
        booking={detailBooking}
        open={detailOpen}
        onOpenChange={handleDetailOpenChange}
        onDeleted={() => handleDetailOpenChange(false)}
        hideStatusActions
      />
    </div>
  )
}
