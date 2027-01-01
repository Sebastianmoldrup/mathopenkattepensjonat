---
title: Versioned pricing
status: shipped
created: 2026-10-03
updated: 2027-01-01
branch: –
commits: [afe34e7]
migrations: []
---

# Versioned pricing

> Backfilled 2026-11-15 from the planning sessions of 2026-10-03 and 2026-11-06.

## Summary
All prices live in `PRICING_VERSIONS` (`lib/booking/types.ts`), and each version has
an `effectiveFrom` date. `getActivePricing()` picks the newest version that has
started. `booking.price` is a snapshot written at creation and is never recomputed.

## What is shipped (`afe34e7`)
- `PRICING_VERSIONS` + `getActivePricing(asOf = now)`.
- `createBooking` recomputes the price server-side using the server's clock.
- `/priser` and the booking wizard read from it.
- Baseline version (2020-01-01), plus the first real change from 2027-01-01:
  standard/senior comfort +20 kr per cage per night, suite 450 low / 480 high (see Decisions).

## What was built in a session but is NOT in the repo
The 2026-11-06 session built the following:
- Per-day version lookup inside `calculatePriceBreakdown`, so a stay that straddles
  a change date bills the old price for days before it and the new price after.
- `getPriceChangeNotice()` + `PriceChangeNoticeDialog.tsx`, a popup the customer
  must acknowledge on the Summary step before submitting.

As of 2026-11-15 none of this is in the repo (no dialog file, `calculatePriceBreakdown`
still uses one version for the whole stay based on "now", and the working tree is clean).
It was either discarded or never committed.

## Open questions
- [ ] Per-day pricing (a stay straddling a change date billed per night by that
      night's version): designed 2026-12-30/2027-01-01 as "option C", **parked**. The
      2027-01-01 change applies by booking date instead. Revisit if a future change is
      dated ahead. Then the marketing pages also need dynamic rendering (they read
      "today's" prices at build time) and "today" should be computed in Europe/Oslo.
- [x] Real new prices and their effective date from the owner (2027-01-01).
- [x] Hardcoded prices outside the engine now read from `getActivePricing()`.

## Decisions
- 2026-11-06 – The price stays a frozen snapshot per booking. Price changes never affect existing bookings.
- 2027-01-01 – Price increase for bookings created from 2027-01-01: standard and senior
  comfort +20 kr per cage per night (240/340 low, 270/370 high); suite 450 low / 480 high
  for 1–3 cats (was 400/450). The version is picked by booking date, not stay dates. A 2× standard split
  (3 cats) prices each cage by its own cat count (340 + 240), so it's +40/night.
- 2027-01-01 – `createBooking` requires `expectedPrice` (the total the customer saw) and
  rejects on mismatch instead of saving a price the customer wasn't shown (stale tabs
  across a deploy, wrong client clock). It's compared, never stored.
- 2027-01-01 – `PRICING_VERSIONS` is validated at module load (every cage/season/cat count
  up to `maxCats` present and > 0, sorted ascending), so a bad table fails `pnpm build`.
- 2026-11-06 – The notice is shown at the Summary step (the cage type must be known to compute kr), authed flow only.

## Changelog
- 2026-10-16 – baseline versioning shipped (`afe34e7`)
- 2026-11-06 – per-day pricing + notice built in a session, not in the repo
- 2027-01-01 – new price version (standard/senior +20 kr, suite 450/480), hardcoded marketing prices moved to `getActivePricing()`,
  table validation, `expectedPrice` check
