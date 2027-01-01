'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'
import { isCancelledToday, type CancellationListEntry } from './cancellations'

// Daily cancellations view (/admin/avbestillinger) -- migration 019,
// docs/features/avbestillinger-daily.md. The fee-oriented
// adminGetCancellations / adminUpdateFeeStatus / adminSendFeeReminder in
// ./actions.ts are deliberately left in place (unused by the UI for now).

export async function adminGetCancellationList(): Promise<{
  entries: CancellationListEntry[]
  error: string | null
}> {
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('admin_get_cancellation_list')
  if (error) {
    console.error('[adminGetCancellationList]', error.message)
    return { entries: [], error: 'Kunne ikke hente avbestillinger.' }
  }
  return {
    entries: (data ?? []).map((row: CancellationListEntry) => ({
      ...row,
      cage_labels: Array.isArray(row.cage_labels) ? row.cage_labels : [],
      // numeric columns can arrive as strings from PostgREST
      price: row.price == null ? null : Number(row.price),
      cancellation_fee:
        row.cancellation_fee == null ? null : Number(row.cancellation_fee),
    })),
    error: null,
  }
}

/** Number of cancellations made today (Oslo time) -- the admin nav badge.
 * Returns 0 on any error so the menu never breaks. */
export async function adminCountTodayCancellations(): Promise<number> {
  const { entries, error } = await adminGetCancellationList()
  if (error) return 0
  const now = new Date()
  return entries.filter((e) => isCancelledToday(e, now)).length
}

/** Hides (not deletes) the given cancelled bookings from the admin list.
 * No email is sent and nothing customer-facing changes. */
export async function adminHideCancellations(
  bookingIds: string[]
): Promise<{ success: boolean; hidden?: number; error?: string }> {
  if (bookingIds.length === 0) return { success: true, hidden: 0 }
  const supabase = await createClient()
  const { data, error } = await supabase.rpc('admin_hide_cancellations', {
    p_booking_ids: bookingIds,
  })
  if (error) {
    console.error('[adminHideCancellations]', error.message)
    return { success: false, error: 'Kunne ikke slette avbestillingene.' }
  }
  revalidatePath('/admin/avbestillinger')
  return { success: true, hidden: typeof data === 'number' ? data : 0 }
}
