import { Season } from './types'
import { getSeason } from './pricing'

// ─── Opening hours ──────────────────────────────────────────────────────────
// Single source of truth for delivery/pickup hours, referenced by the
// marketing pages (as display copy), the booking-flow time picker
// (TimeSelection.tsx, admin's BookingDetailDialog.tsx) and the Saturday
// closure in availability.ts (isClosedSaturday) -- update it here, not per-page.
//
// Low season:  weekdays 18:30-19:30, Saturday closed, Sunday 19:00-20:00.
// High season: weekdays 18:30-20:00, Saturday closed, Sunday 19:00-20:00.
// "High season" follows the same definition as pricing (getSeason /
// FIXED_HIGH_SEASON_RANGES / Easter week), Christmas included.

export interface TimeRange {
  opens: string // HH:mm
  closes: string // HH:mm
}

export const OPENING_HOURS: Record<
  Season,
  { weekday: TimeRange; saturday: TimeRange | null; sunday: TimeRange }
> = {
  low: {
    weekday: { opens: '18:30', closes: '19:30' },
    saturday: null,
    sunday: { opens: '19:00', closes: '20:00' },
  },
  high: {
    weekday: { opens: '18:30', closes: '20:00' },
    saturday: null,
    sunday: { opens: '19:00', closes: '20:00' },
  },
}

/** Formats a range as e.g. "18:30–19:30" for display. */
export function formatRange(range: TimeRange): string {
  return `${range.opens}–${range.closes}`
}

/** One-line summary of a season's open days, e.g. "man–fre 18:30–19:30, søn 19:00–20:00".
 * Used for phone hours (Footer, ContactCTA), which follow the opening hours. */
export function formatSeasonSummary(season: Season): string {
  const h = OPENING_HOURS[season]
  return [
    `man–fre ${formatRange(h.weekday)}`,
    h.saturday && `lør ${formatRange(h.saturday)}`,
    `søn ${formatRange(h.sunday)}`,
  ]
    .filter(Boolean)
    .join(', ')
}

/** Returns the opening hours for a specific calendar date, or null if closed that day. */
export function getOpeningHoursForDate(date: Date): TimeRange | null {
  const season: Season = getSeason(date)
  const day = date.getDay() // 0 = Sunday, 6 = Saturday
  const hours = OPENING_HOURS[season]
  if (day === 0) return hours.sunday
  if (day === 6) return hours.saturday
  return hours.weekday
}

/** True if `time` (HH:mm) is one of the bookable 15-minute slots on `date`.
 * Used server-side by createBooking and to drop stale wizard times. */
export function isValidSlot(date: Date, time: string | null | undefined): boolean {
  if (!time) return false
  const range = getOpeningHoursForDate(date)
  return range !== null && generateSlots(range).includes(time)
}

export function isOpenOnDate(date: Date): boolean {
  return getOpeningHoursForDate(date) !== null
}

/**
 * Start times of each stepMinutes-wide slot fully contained in range, e.g.
 * ("18:30"-"19:30", 15) -> ["18:30", "18:45", "19:00", "19:15"]. Every
 * current window divides evenly (60min/90min ÷ 15min); a window that
 * doesn't just drops its last partial slot rather than erroring.
 */
export function generateSlots(range: TimeRange, stepMinutes = 15): string[] {
  const toMinutes = (hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number)
    return h * 60 + m
  }
  const toHHMM = (totalMinutes: number) => {
    const h = Math.floor(totalMinutes / 60)
    const m = totalMinutes % 60
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
  }

  const opens = toMinutes(range.opens)
  const closes = toMinutes(range.closes)
  const slots: string[] = []
  for (let start = opens; start + stepMinutes <= closes; start += stepMinutes) {
    slots.push(toHHMM(start))
  }
  return slots
}
