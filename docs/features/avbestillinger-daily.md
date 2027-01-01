---
title: "Avbestillinger: daily view"
status: in-progress
created: 2026-12-14
updated: 2027-01-01
branch: feat/avbestillinger-daily
commits: []
migrations: [019]
---

# Avbestillinger: daily view

## Summary
`/admin/avbestillinger` is a feed grouped by the **day the booking was cancelled**
(Oslo time): "I dag", "I går", then "Mandag 28. desember" (with the year when it
isn't the current year), and a final "Dato ukjent" group. Newest first, both across
and within days. Each group header shows a count. The admin
menu shows a badge with today's count. The fee-tracking UI is removed because
the owner handles fees manually.

## Context
The old page listed every cancellation with fee tools (mark paid, reminder email,
edit fee) and filters, but it had no idea *when* something was cancelled: `bookings`
had no `cancelled_at` (and no `updated_at`). The cancel RPCs (`admin_cancel_booking`,
`customer_cancel_booking_with_fee`) only set status, `cancelled_by` and the fee fields.

## Scope
- In:
  - The two lists.
  - Each row shows: cancellation time (kl. HH:mm, day in the header), stay period,
    cage ("Bur N"), price, cancellation fee if any (read-only), owner name (opens
    `BookingDetailDialog`), cats, and who cancelled (admin or customer).
  - A "Kommende"/"Passert" badge per row, and a waitlist-overlap hint.
  - Two summary cards.
  - "Fjern eldre enn i dag (N)" above the feed, with a confirm popup.
  - The menu badge.
- Out:
  - The fee UI. It's in git history at `91d64e9`
    (`components/admin/AvbestillingerContent.tsx`), and the server actions
    `adminGetCancellations`, `adminUpdateFeeStatus` and `adminSendFeeReminder`
    plus the RPC `admin_get_cancellations` are kept, so restoring it is a UI-only job.
  - Customer-facing changes.

## Data model / SQL
Migration `019_cancellations_daily.sql` (manual, gitignored):
- `bookings.cancelled_at timestamptz`. A `BEFORE UPDATE OF status` trigger sets it
  when status changes to `cancelled` and clears it when status leaves `cancelled`.
  The trigger covers every cancel path without editing the cancel RPCs.
- `bookings.admin_hidden_at timestamptz`. "Slett alle" **hides** rows instead of
  deleting them. Only the new list RPC reads this column.
- `admin_get_cancellation_list()` (dropped and recreated, so it's safe to re-run) returns
  the rows that are cancelled and not hidden: period, `cancelled_at`, `cancelled_by`,
  `price`, `cancellation_fee` (cast to numeric), owner, cats, `cage_labels[]`, and
  `waitlist_overlap` (the count of `waitlist` bookings whose dates overlap, with
  both ends inclusive).
- `admin_hide_cancellations(uuid[])` hides exactly the ids shown in the confirm
  dialog and returns the count. It's admin-guarded.

## UI
- Cards:
  - "Avbestilt i dag" (shown in red when greater than 0).
  - "Frigjort plass (kommende opphold)", which counts stays that haven't ended.
- Row layout:
  - Line 1: owner name (link-styled button that opens the popup) and the
    cancellation time ("I dag kl. 09:32", "12.12.2026 kl. 09:32" or "Dato ukjent").
  - Line 2: cats · Bur N.
  - Line 3: the period, then badges for Kommende/Passert and Avlyst av oss /
    Avbestilt av kunde. When the stay is upcoming and overlaps the waitlist, an
    amber "Venteliste i perioden" badge (no count) links to `/admin/bookinger`.
- Menu:
  - Desktop sidebar and the mobile sheet: a red count badge on "Avbestillinger".
  - Mobile bottom bar: a red dot on "Mer".
  - The count is refetched on every navigation (`useTodayCancellationCount`).

## Affected existing code
| File | Change |
|---|---|
| `app/admin/avbestillinger/page.tsx` | Uses `adminGetCancellationList`, new subtitle |
| `components/admin/AvbestillingerContent.tsx` | Rewritten |
| `components/admin/AdminNav.tsx` | Badge support in `AdminNavLinks` |
| `components/admin/AdminMobileNav.tsx` | Dot on "Mer" |
| `lib/admin/cancellations.ts` | New: pure helpers (sort, group by Oslo day, day labels, formatting) |
| `lib/admin/cancellationActions.ts` | New: server actions |
| `lib/hooks/useTodayCancellationCount.ts` | New: shared badge fetch (5 s request reuse) |

## Not affected
- Cancel flows, emails, fees stored on bookings, the customer's "Mine bookinger",
  revenue/§5 exports.
- `cage_assignments`: cancelling doesn't delete them (verified against both
  RPC definitions 2026-12-14), and `admin_get_cage_assignments` only returns
  confirmed bookings, so leftover rows don't block cages.

## Edge cases
- Cancellations made before 019 have `cancelled_at = NULL`. They land in the last
  group, "Dato ukjent", ordered by booking creation (newest first).
- "Today" means the Oslo date. The server runs in UTC; this is tested with TZ=UTC
  at 00:30 Oslo time.
- A booking moved back out of `cancelled` loses `cancelled_at` and
  `admin_hidden_at`. If it's cancelled again, it reappears with the new time.
- A cancellation that arrives while the confirm dialog is open isn't hidden,
  because only the ids that were shown get hidden.
- Pending bookings cancelled before cage assignment show "Ingen bur".
- Until 019 is applied, the page shows "Kunne ikke hente avbestillinger." and the
  badge shows 0.

## Decisions
- 2026-12-14: Fee UI removed and kept in history; fees are handled manually.
- 2026-12-14: "Slett alle" hides instead of hard-deleting (8 tables reference
  bookings, the customer's history is preserved, and it can be undone in SQL).
  No email is sent.
- 2026-12-14: Show the whole stay period, plus the cancelled-by badge.
- 2027-01-01: Resumed from the WIP stash. The I dag/Tidligere split is replaced by day
  groups (common dashboard/activity-feed pattern: relative labels for today/yesterday,
  weekday + date after that). Rows show only the time, since the date is in the header.
  No sticky headers, because the admin `<main>` is its own scroll container.
- 2027-01-01: Price and cancellation fee are shown per row as read-only info. The owner
  handles fees manually, but needs the amounts. "Slett alle" is renamed "Fjern eldre enn
  i dag" and hides everything not cancelled today, including unknown dates.
- 2027-01-01: The waitlist badge says only "Venteliste i perioden" (with a tooltip), no count. The
  count was misleading, because it matched neither cage type nor cat count. The overlap is now
  night-based (`<`/`>`), so a waitlisted stay starting on the cancelled stay's check-out day no
  longer counts.
- 2027-01-01: Customer side unchanged, by decision. A cancellation takes effect at once, with no
  request/approval step and no separate "Avbestillinger" tab on Min side (cancelled bookings stay
  under Historikk). The customer's "Avbestilling bekreftet" email (with the fee amount and payment
  info) is kept. The admin handles fees.
- 2026-12-14: Cards replaced with "Avbestilt i dag" and "Frigjort plass".
  Waitlist overlap is shown per upcoming row.

## Verification
- `tsc` clean, lint clean on the changed files.
- Standalone helper tests pass (sorting, today/earlier split around Oslo
  midnight, labels).
- After 019 is applied: run the verification queries at the bottom of the
  migration, then do a browser check (popup opens; do NOT press "Slett alle"
  on prod unless intended).

## Changelog
- 2026-12-14: created, built on `feat/avbestillinger-daily`
- 2027-01-01 – resumed on `feat/avbestillinger-daily`, day-grouped feed, price/fee per row
