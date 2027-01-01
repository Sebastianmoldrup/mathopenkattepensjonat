'use client'

import { formatDateNO, parseDateStr } from '@/lib/booking/pricing'
import {
  formatRange,
  generateSlots,
  getOpeningHoursForDate,
} from '@/lib/booking/hours'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

// Pure slot selection: customers pick a 15-minute slot inside opening hours
// for both check-in and check-out. No "none of these fit" option and no
// free-text time wishes -- exceptions are arranged with staff directly, and
// admin can still set any time in BookingDetailDialog.

interface TimeSelectionProps {
  dateFrom: string
  dateTo: string
  checkinTime: string | null
  checkoutTime: string | null
  onCheckinTimeChange: (time: string | null) => void
  onCheckoutTimeChange: (time: string | null) => void
  onNext: () => void
  onBack: () => void
}

function SlotGrid({
  label,
  date,
  selected,
  onSelectSlot,
}: {
  label: string
  date: Date
  selected: string | null
  onSelectSlot: (slot: string) => void
}) {
  const range = getOpeningHoursForDate(date)

  if (!range) {
    // Shouldn't happen -- closed days (Saturdays) are already blocked as
    // check-in/check-out days in the calendar -- but degrade gracefully.
    return (
      <div className="space-y-2">
        <p className="text-sm font-medium">
          {label} · {formatDateNO(date)}
        </p>
        <p className="text-sm text-muted-foreground">
          Stengt denne dagen. Gå tilbake og velg en annen dato.
        </p>
      </div>
    )
  }

  const slots = generateSlots(range)

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">
        {label} · {formatDateNO(date)}{' '}
        <span className="font-normal text-muted-foreground">
          ({formatRange(range)})
        </span>
      </p>
      <div className="flex flex-wrap gap-2">
        {slots.map((slot) => (
          <button
            key={slot}
            type="button"
            onClick={() => onSelectSlot(slot)}
            aria-pressed={selected === slot}
            className={cn(
              'rounded-lg border px-3 py-1.5 text-sm transition-colors',
              selected === slot
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border hover:bg-muted/50'
            )}
          >
            {slot}
          </button>
        ))}
      </div>
    </div>
  )
}

export function TimeSelection({
  dateFrom,
  dateTo,
  checkinTime,
  checkoutTime,
  onCheckinTimeChange,
  onCheckoutTimeChange,
  onNext,
  onBack,
}: TimeSelectionProps) {
  const dateFromDate = parseDateStr(dateFrom)
  const dateToDate = parseDateStr(dateTo)

  const canProceed = checkinTime !== null && checkoutTime !== null

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">
          Leverings- og hentetidspunkt
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Velg når du leverer og henter katten innenfor åpningstiden.
        </p>
      </div>

      <SlotGrid
        label="Innsjekk"
        date={dateFromDate}
        selected={checkinTime}
        onSelectSlot={(slot) =>
          onCheckinTimeChange(checkinTime === slot ? null : slot)
        }
      />

      <SlotGrid
        label="Utsjekk"
        date={dateToDate}
        selected={checkoutTime}
        onSelectSlot={(slot) =>
          onCheckoutTimeChange(checkoutTime === slot ? null : slot)
        }
      />

      <div className="flex justify-between pt-2">
        <Button variant="outline" onClick={onBack}>
          Tilbake
        </Button>
        <Button onClick={onNext} size="lg" disabled={!canProceed}>
          Neste
        </Button>
      </div>
    </div>
  )
}
