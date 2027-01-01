'use server'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { Booking, BookingWithCats, Cat } from './types'
import { calculatePriceBreakdown, parseDateStr } from './pricing'
import { isClosedSaturday } from './availability'
import { isValidSlot } from './hours'

// ─── User ─────────────────────────────────────────────────────────────────────

export async function getUser() {
  const supabase = await createServerClient()
  const { data, error } = await supabase.auth.getUser()
  if (error || !data.user) return null
  return data.user
}

// ─── Cats ─────────────────────────────────────────────────────────────────────

export async function getUserCats(userId: string): Promise<Cat[]> {
  const supabase = await createServerClient()
  const { data, error } = await supabase
    .from('cats')
    .select('id, name, breed, gender, age, image_url, owner_id')
    .eq('owner_id', userId)
    .order('name', { ascending: true })

  if (error) {
    console.error('[getUserCats]', error.message)
    return []
  }

  return (data ?? []).map((row: any) => ({
    ...row,
    status: row.status ?? 'pending',
    outdoor_cage_requested: row.outdoor_cage_requested ?? false,
    waitlist_requested: row.waitlist_requested ?? false,
  }))
}

// ─── Bookings ─────────────────────────────────────────────────────────────────

// Booking window runs through 31 Dec two calendar years from now (e.g. in
// 2026, bookable through 31 Dec 2028) -- must match DateRangeSelection.tsx's
// `maxDate`, since this is the data (existing bookings, for cat-conflict
// blocking) that backs whatever the calendar lets someone pick. Widening one
// without the other would let the calendar show dates as free that this
// fetch never actually checked.
export async function getUpcomingBookings(): Promise<BookingWithCats[]> {
  const supabase = await createServerClient()

  const today = new Date()
  const maxDate = new Date(today.getFullYear() + 2, 11, 31)

  const fromStr = toLocalDateStr(today)
  const toStr = toLocalDateStr(maxDate)

  const { data: bookingRows, error: bookingError } = await supabase.rpc(
    'get_bookings_for_availability',
    { from_date: fromStr, to_date: toStr }
  )

  if (bookingError) {
    console.error('[getUpcomingBookings] rpc error:', bookingError.message)
    return []
  }

  if (!bookingRows || bookingRows.length === 0) return []

  const bookingIds = bookingRows.map((r: any) => r.id)

  const { data: catRows, error: catError } = await supabase
    .from('booking_cats')
    .select('booking_id, cat_id')
    .in('booking_id', bookingIds)

  if (catError) {
    console.error('[getUpcomingBookings] booking_cats error:', catError.message)
  }

  const catMap = new Map<string, string[]>()
  for (const row of catRows ?? []) {
    if (!catMap.has(row.booking_id)) catMap.set(row.booking_id, [])
    catMap.get(row.booking_id)!.push(row.cat_id)
  }

  return bookingRows.map((row: any) => ({
    id: row.id,
    user_id: row.user_id,
    date_from: row.date_from,
    date_to: row.date_to,
    cage_type: row.cage_type,
    cage_count: row.cage_count,
    num_cats: row.num_cats,
    price: row.price,
    status: row.status ?? 'pending',
    special_instructions: row.special_instructions,
    outdoor_cage_requested: row.outdoor_cage_requested ?? false,
    waitlist_requested: row.waitlist_requested ?? false,
    created_at: row.created_at,
    cat_ids: catMap.get(row.id) ?? [],
  }))
}

export async function getUserBookings(userId: string): Promise<Booking[]> {
  const supabase = await createServerClient()

  const { data, error } = await supabase
    .from('bookings')
    .select(
      'id, user_id, date_from, date_to, cage_type, cage_count, num_cats, price, status, special_instructions, outdoor_cage_requested, waitlist_requested, created_at'
    )
    .eq('user_id', userId)
    .order('date_from', { ascending: false })

  if (error) {
    console.error('[getUserBookings]', error.message)
    return []
  }

  return data ?? []
}

// ─── Create Booking ───────────────────────────────────────────────────────────

export interface CreateBookingPayload {
  userId: string
  catIds: string[]
  catNames: string[]
  dateFrom: string // YYYY-MM-DD
  dateTo: string // YYYY-MM-DD
  cageType: import('./types').CageType
  cageCount: number
  numCats: number
  specialInstructions?: string
  wantsOutdoorCage?: boolean
  waitlistRequested?: boolean
  checkinTime: string // HH:mm, must be a bookable slot on dateFrom
  checkoutTime: string // HH:mm, must be a bookable slot on dateTo
  // The total the customer was shown. Compared, never stored -- the stored
  // price is always the server's own calculation below.
  expectedPrice: number
  userEmail: string
  userFirstName: string
}

export async function createBooking(
  payload: CreateBookingPayload
): Promise<void> {
  const supabase = await createServerClient()

  // Saturday closure (all year -- see isClosedSaturday) -- the wizard's calendar already blocks
  // this client-side, but createBooking is a server action callable
  // directly, so it needs the same guard rather than trusting the client.
  if (
    isClosedSaturday(parseDateStr(payload.dateFrom)) ||
    isClosedSaturday(parseDateStr(payload.dateTo))
  ) {
    throw new Error(
      'Vi er stengt på lørdager for inn- og utsjekk. Velg fredag eller søndag i stedet.'
    )
  }

  // Check-in/check-out time must be one of the 15-minute slots inside
  // opening hours -- the wizard only offers those, but the action is
  // callable directly (and an old tab could still send a missing time).
  if (
    !isValidSlot(parseDateStr(payload.dateFrom), payload.checkinTime) ||
    !isValidSlot(parseDateStr(payload.dateTo), payload.checkoutTime)
  ) {
    throw new Error(
      'Velg inn- og utsjekktidspunkt innenfor åpningstiden. Gå tilbake til steget «Tidspunkt».'
    )
  }

  // Cat conflict check
  const { data: hasConflict, error: conflictError } = await supabase.rpc(
    'check_cat_conflict',
    {
      cat_ids: payload.catIds,
      from_date: payload.dateFrom,
      to_date: payload.dateTo,
    }
  )

  if (conflictError)
    throw new Error('Kunne ikke verifisere tilgjengelighet. Prøv igjen.')
  if (hasConflict)
    throw new Error(
      'En eller flere av kattene er allerede booket i denne perioden.'
    )

  // Cage availability check
  // const { data: cageAvailable, error: cageError } = await supabase.rpc(
  //   'check_cage_availability',
  //   {
  //     p_cage_type: payload.cageType,
  //     p_cage_count: payload.cageCount,
  //     p_date_from: payload.dateFrom,
  //     p_date_to: payload.dateTo,
  //   }
  // )
  //
  // if (cageError)
  //   throw new Error('Kunne ikke verifisere burstilgjengelighet. Prøv igjen.')
  // if (!cageAvailable && !payload.waitlistRequested) {
  //   throw new Error(
  //     'Beklager, dette buret er ikke lenger tilgjengelig for valgte datoer.'
  //   )
  // }

  // Price is computed here, server-side, rather than trusted from the
  // client -- calculatePriceBreakdown's version lookup (getActivePricing)
  // defaults to "now", so this uses the SERVER's clock to decide which
  // price list applies, not whatever the browser had cached on page load.
  // The price version is picked by booking date (when this runs), not by
  // the stay's dates.
  const breakdown = calculatePriceBreakdown(
    payload.cageType,
    payload.cageCount,
    payload.numCats,
    payload.dateFrom,
    payload.dateTo
  )

  // Refuse to save a price the customer wasn't shown: a tab opened before a
  // price change (or before a deploy) quotes with the old code/prices while
  // this server uses the new ones. Missing expectedPrice = client code older
  // than this check, so it's treated the same way.
  if (
    typeof payload.expectedPrice !== 'number' ||
    payload.expectedPrice !== breakdown.totalPrice
  ) {
    // A client whose own clock is wrong would also land here on every try
    // (it picks the price version by its local "now"), hence the contact hint.
    console.error('[createBooking] price mismatch', {
      expected: payload.expectedPrice,
      actual: breakdown.totalPrice,
    })
    throw new Error(
      'Prisene er oppdatert siden du åpnet siden. Last inn siden på nytt for å se gjeldende pris. Kontakt oss hvis feilen gjentar seg.'
    )
  }

  // Insert booking
  const { data: bookingId, error: insertError } = await supabase.rpc(
    'create_booking_with_cats',
    {
      p_user_id: payload.userId,
      p_date_from: payload.dateFrom,
      p_date_to: payload.dateTo,
      p_cage_type: payload.cageType,
      p_cage_count: payload.cageCount,
      p_num_cats: payload.numCats,
      p_price: breakdown.totalPrice,
      p_cat_ids: payload.catIds,
      p_special_instructions: payload.specialInstructions ?? null,
      p_wants_outdoor_cage: payload.wantsOutdoorCage ?? false,
      p_waitlist_requested: payload.waitlistRequested ?? false,
      p_checkin_time: payload.checkinTime ?? null,
      p_checkout_time: payload.checkoutTime ?? null,
      // Customers no longer send time notes; the column stays for old
      // bookings and admin edits.
      p_time_notes: null,
    }
  )

  if (insertError || !bookingId) {
    console.error('[createBooking] insert failed:', insertError?.message)
    throw new Error('Kunne ikke opprette booking. Prøv igjen.')
  }

  // ── Lagre snapshot ──────────────────────────────────────────────────
  // Goes through a SECURITY DEFINER RPC rather than a direct table
  // insert -- booking_snapshots has RLS enabled with no INSERT policy
  // for plain authenticated users, so a direct insert here always failed
  // (42501, silently swallowed by this same try/catch) and no snapshot
  // was ever actually recorded. See create_booking_snapshot in migration
  // 016 for the ownership check this now goes through instead.
  try {
    const { data: userProfile } = await supabase
      .from('users')
      .select('first_name, last_name, email, phone, address')
      .eq('id', payload.userId)
      .single()

    const { data: catRows } = await supabase
      .from('cats')
      .select('name, gender, breed, age, id_chip')
      .in('id', payload.catIds)

    const { error: snapshotError } = await supabase.rpc(
      'create_booking_snapshot',
      {
        p_booking_id: bookingId,
        p_owner_name: userProfile
          ? `${userProfile.first_name ?? ''} ${userProfile.last_name ?? ''}`.trim()
          : payload.userFirstName,
        p_owner_email: userProfile?.email ?? payload.userEmail,
        p_owner_phone: userProfile?.phone ?? null,
        p_owner_address: userProfile?.address ?? null,
        p_cats: (catRows ?? []).map((c) => ({
          name: c.name,
          gender: c.gender,
          breed: c.breed,
          age: c.age,
          id_chip: c.id_chip,
        })),
      }
    )
    if (snapshotError) throw snapshotError
  } catch (snapshotErr) {
    console.error('[createBooking] snapshot failed:', snapshotErr)
  }

  // Send confirmation email
  try {
    await sendBookingRequestEmail({
      userEmail: payload.userEmail,
      userFirstName: payload.userFirstName ?? '',
      catNames: payload.catNames,
      dateFrom: payload.dateFrom,
      dateTo: payload.dateTo,
      days: breakdown.totalDays,
      wantsOutdoorCage: payload.wantsOutdoorCage ?? false,
      waitlistRequested: payload.waitlistRequested ?? false,
    })
  } catch (emailErr) {
    // Don't fail the booking if email fails
    console.error('[createBooking] email failed:', emailErr)
  }
}

// ─── Email ────────────────────────────────────────────────────────────────────

export async function sendBookingRequestEmail(payload: {
  userEmail: string
  userFirstName: string
  catNames: string[]
  dateFrom: string
  dateTo: string
  days: number
  wantsOutdoorCage?: boolean
  waitlistRequested?: boolean
}): Promise<void> {
  const { Resend } = await import('resend')
  const resend = new Resend(process.env.RESEND_API_KEY)
  const firstName = payload.userFirstName || 'der'
  const catList = payload.catNames.join(', ')

  const outdoorNote = payload.wantsOutdoorCage
    ? `<tr><td style="padding:5px 0;color:#666;">Utebur</td><td style="padding:5px 0;font-weight:bold;">Ønsket (ikke garantert)</td></tr>`
    : ''
  const waitlistNote = payload.waitlistRequested
    ? `<tr><td style="padding:5px 0;color:#666;">Venteliste</td><td style="padding:5px 0;font-weight:bold;">Du vil bli satt på venteliste dersom oppholdet er fullbooket.</td></tr>`
    : ''

  await resend.emails.send({
    from: 'Mathopen Kattepensjonat <post@mathopenkattepensjonat.no>',
    to: payload.userEmail,
    subject: '📋 Bookingforespørsel mottatt – Mathopen Kattepensjonat',
    html: `<!DOCTYPE html><html lang="no"><head><meta charset="UTF-8" /></head><body style="margin:0;padding:0;background:#f5f0eb;"><div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;background:#fff;"><div style="padding:32px;"><h2 style="color:#2C3E50;margin-top:0;">Hei ${firstName}! 🐾</h2><p style="font-size:15px;color:#444;line-height:1.7;">Takk for at du sendte inn en bookingforespørsel til <strong>Mathopen Kattepensjonat</strong>! Vi er glade for at du vurderer oss for <strong>${catList}</strong>.</p><div style="background:#f9f6f2;border-radius:8px;padding:20px;margin:24px 0;border:1px solid #e8e0d8;"><p style="margin:0 0 12px;font-size:13px;font-weight:bold;color:#888;text-transform:uppercase;letter-spacing:0.5px;">Din forespørsel</p><table style="width:100%;border-collapse:collapse;font-size:14px;"><tr><td style="padding:5px 0;color:#666;width:130px;">Katter</td><td style="padding:5px 0;font-weight:bold;">${catList}</td></tr><tr><td style="padding:5px 0;color:#666;">Innsjekk</td><td style="padding:5px 0;font-weight:bold;">${payload.dateFrom}</td></tr><tr><td style="padding:5px 0;color:#666;">Utsjekk</td><td style="padding:5px 0;font-weight:bold;">${payload.dateTo}</td></tr><tr><td style="padding:5px 0;color:#666;">Dager</td><td style="padding:5px 0;font-weight:bold;">${payload.days} ${payload.days === 1 ? 'dag' : 'dager'}</td></tr>${outdoorNote}${waitlistNote}</table></div><div style="background:#fff8e1;border-left:4px solid #f59e0b;padding:14px 20px;border-radius:4px;font-size:14px;margin:0 0 24px;line-height:1.7;color:#78350f;"><p style="margin:0;font-weight:bold;">Dette er en forespørsel — ikke en bekreftet booking</p><p style="margin:8px 0 0;">Vi behandler forespørsler fortløpende. Du vil høre fra oss innen <strong>3 arbeidsdager</strong>.</p></div><p style="font-size:14px;color:#555;">Spørsmål? <a href="mailto:post@mathopenkattepensjonat.no" style="color:#c8b49a;">post@mathopenkattepensjonat.no</a> eller <a href="tel:+4747322279" style="color:#c8b49a;">+47 473 22 279</a>.</p></div><div style="background:#c8b49a;padding:24px 32px;"><table style="width:100%;border-collapse:collapse;margin-bottom:14px;"><tr><td style="vertical-align:middle;width:108px;"><img src="https://cccacsaixeqraulymlwo.supabase.co/storage/v1/object/public/logo/logo.webp" alt="Mathopen Kattepensjonat" width="100" height="100" style="display:block;border-radius:12px;object-fit:cover;" /></td><td style="vertical-align:middle;padding-left:18px;"><p style="margin:0 0 4px;font-size:17px;font-weight:bold;color:#fff;">Mathopen Kattepensjonat AS</p><p style="margin:0;font-size:13px;color:rgba(255,255,255,0.85);font-style:italic;">Det trygge hjemmet mens du er bortreist</p></td></tr></table><table style="width:100%;border-collapse:collapse;border-top:1px solid rgba(255,255,255,0.25);padding-top:14px;margin-top:14px;"><tr><td style="padding:2px 0;font-size:12px;color:rgba(255,255,255,0.9);">📞 <a href="tel:+4747322279" style="color:#fff;text-decoration:none;">+47 473 22 279</a></td></tr><tr><td style="padding:2px 0;font-size:12px;color:rgba(255,255,255,0.9);">🏠 Storingavika 2, 5174 Mathopen</td></tr><tr><td style="padding:2px 0;font-size:12px;color:rgba(255,255,255,0.9);">🌐 <a href="https://mathopenkattepensjonat.no" style="color:#fff;text-decoration:none;">mathopenkattepensjonat.no</a></td></tr><tr><td style="padding:2px 0;font-size:12px;color:rgba(255,255,255,0.9);">✉️ <a href="mailto:post@mathopenkattepensjonat.no" style="color:#fff;text-decoration:none;">post@mathopenkattepensjonat.no</a></td></tr></table></div></div></body></html>`,
  })
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function toLocalDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
