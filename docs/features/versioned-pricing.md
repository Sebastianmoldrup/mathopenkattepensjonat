---
title: Versioned pricing
status: shipped (partially)
created: 2026-10-03
updated: 2026-11-15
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
- Only the baseline version (2020-01-01) exists, so no real price change is scheduled.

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
- [ ] Rebuild the per-day pricing + notice? This is needed before the first real
      price change if stays will straddle the change date.
- [ ] Real new prices and their effective date from the owner.
- [ ] Hardcoded prices outside the engine (`rom-og-fasiliteter/layout.tsx`, three guide
      pages, `PricingSection.tsx`) still don't read from `getActivePricing()`.

## Decisions
- 2026-11-06 – The price stays a frozen snapshot per booking. Price changes never affect existing bookings.
- 2026-11-06 – The notice is shown at the Summary step (the cage type must be known to compute kr), authed flow only.

## Changelog
- 2026-10-16 – baseline versioning shipped (`afe34e7`)
- 2026-11-06 – per-day pricing + notice built in a session, not in the repo
