---
title: Waitlist cleanup
status: in-progress
created: 2026-10-18
updated: 2026-11-15
branch: –
commits: []
migrations: ["017"]
---

# Waitlist cleanup

> Backfilled 2026-11-15 from the sessions of 2026-10-18, 2026-11-11 and 2026-11-12.

## Summary
Expired `waitlist` bookings are removed silently (no email). This happens
automatically via pg_cron, and the plan adds an on-demand admin button.

## Status
- **017** (`pg_cron` daily job, deletes waitlist bookings with `date_to < current_date`
  and their related rows) is written. **Whether it's applied in production is unconfirmed.** Check with:
  `select jobname, schedule, active from cron.job where jobname = 'delete-stale-waitlist-bookings';`
- The admin button is planned, not built.

## Plan: admin button
- One shared SQL function holds the "stale" rule. The cron job and a new
  `admin_delete_stale_waitlist_bookings()` (is_admin-guarded) both call it, and the
  admin function returns the number of rows deleted.
- Server action `adminPurgeStaleWaitlist()`. It skips `adminUpdateBookingStatus`, so no
  email is sent, and revalidates `/admin/bookinger`, `/admin` and `/minside/bookinger`.
- `BookingsTable.tsx` (only when `mode === 'details'` and the Venteliste filter is
  active): a "Fjern N utløpte" button and an `AlertDialog` confirmation. The browser
  sends **no IDs**; the server decides what to delete.

## Edge cases (from the 2026-11-12 analysis)
- A status changes in another tab → only the server-side rule decides what gets deleted.
- UTC vs Oslo "today" → use `(now() at time zone 'Europe/Oslo')::date` and show the actual count returned.
- The detail dialog is open on a booking that gets deleted → "Bekreftet" can send an
  email for a booking that no longer exists. This is a pre-existing risk: the confirm
  should fail when 0 rows are updated.
- §5: snapshots get deleted too. That's OK for stays that never happened.
- `deleteCat` stops being blocked by expired waitlist bookings (a positive side effect).

## Open questions
- [ ] Is a booking stale when `date_from` has passed (suggested) or `date_to` (as 017 does now)?
- [ ] Hard delete (as 017 does) or a new `expired` status?
- [ ] Also handle expired `pending` bookings, or waitlist only?
- [ ] Is the button needed at all if the cron job is running?

## Changelog
- 2026-10-18 – 017 written
- 2026-11-11 – button plan
- 2026-11-12 – `/admin/bookinger` impact analysis
