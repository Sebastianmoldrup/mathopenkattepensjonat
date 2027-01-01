# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Workflow for change requests

For any change request (feature, fix, refactor), work in two phases.

**Phase 1: Before implementing**, reply with these headed sections:
1. **Analysis**: the affected area: files, components, server actions, DB tables/RLS, and how data flows through them today.
2. **Suggested change**: the concrete approach (which files change and how). If there are real alternatives, give them with trade-offs and a recommendation.
3. **Things to consider**: what the request doesn't mention but the change touches: other callers, admin vs. customer views, emails, PDF exports, sessionStorage wizard state, migrations, the docs in `docs/features/`.
4. **Edge cases & possible errors**: inputs, states and failures that could break, e.g. date/timezone (CEST), season boundaries, empty/null data, concurrent bookings, RLS denials, failed email sends, mobile layout.

For non-trivial changes, stop after Phase 1 and wait for a go-ahead. For trivial changes (typos, one-line fixes, copy tweaks), keep Phase 1 to a couple of lines and go ahead.

**Phase 2: After implementing**, end with:
1. **Diff summary**: a short text overview per file, e.g.
   ```
   lib/booking/pricing.ts    + minimum 2-day floor applied before discount
   components/booking/X.tsx  ~ show floor note in summary step
   docs/features/foo.md      ~ status → done, decisions updated
   ```
   (`+` added, `~` changed, `-` removed). Mention anything left undone or unverified (e.g. lint/build not run, migration not applied).
2. **Suggested commit message**: in a single code block so it copies cleanly. Use Conventional Commits like the existing history (`feat(scope): …`, `fix(scope): …`, `docs: …`). Keep it as short as possible: a subject line, plus at most 2–3 short sentences of body only if needed. No `Co-Authored-By` line. Suggest only; don't commit unless asked.

## Commands

```bash
pnpm dev        # Start dev server (Next.js)
pnpm build      # Production build
pnpm lint       # ESLint
```

No test suite is configured.

## Environment variables

Required in `.env.local`:
```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
RESEND_API_KEY=
NEXT_PUBLIC_SITE_URL=        # used for metadataBase (OG tags)
```

## Feature design docs

`docs/features/` holds one living design doc per feature (method + index in `docs/features/README.md`, template in `_TEMPLATE.md`).
- Before planning or building a feature, check for an existing doc and read it.
- New feature plan → create `docs/features/<slug>.md` from the template and add it to the README index.
- During/after implementation → update `status`, `commits`, `migrations`, **Decisions** and **Deviations from plan** in the same doc, and keep the README index row in sync.
- Bugs go in `FIXLOG.md`, security narratives in `supabase/SECURITY_FIXES.md` (both gitignored). Design docs are committed, so no customer data or secrets.

## Tech stack

Next.js 15 App Router · TypeScript · Tailwind CSS · shadcn/ui · Supabase (PostgreSQL + Auth + Storage + RLS) · Resend (email) · Vercel (deploy) · pnpm

## Architecture

### Route groups and access control

- `/app/(auth)/` — auth flow pages (login, registrering, glemt-passord, endre-passord, confirm route)
- `/app/minside/` — authenticated customer dashboard (protected by Supabase session)
- `/app/admin/` — admin panel, protected in `proxy.ts` via a Supabase RPC `is_admin()` check; unauthenticated → `/login`, non-admin → `/`
- All other routes are public marketing/info pages

Session handling runs in `proxy.ts` (Next.js middleware). Always create a new Supabase client per function call — never store it in a module-level variable (important for Fluid compute / edge runtime).

### Supabase clients

- `lib/supabase/server.ts` — async server-side client using `@supabase/ssr` + Next.js cookies
- `lib/supabase/client.ts` — browser client for client components
- `lib/supabase/proxy.ts` — session refresh used by the middleware

### Booking system (`lib/booking/`)

The booking wizard has two parallel flows persisted in `sessionStorage`:
- **Guest flow** (`GuestWizardState`): count → dates → cage → summary (unauthenticated user explores availability)
- **Authed flow** (`AuthedWizardState`): cats → dates → cage → summary (logged-in user with real cats)

On login during guest flow, `authedStorage.fromGuest()` hydrates the authed state from the guest state (preserving selected dates/cage).

Key modules:
- `lib/booking/types.ts` — `CAGE_CONFIGS`, `PRICING`, `FIXED_HIGH_SEASON_RANGES`, core interfaces
- `lib/booking/availability.ts` — date-range availability logic, cage usage, cat conflict detection
- `lib/booking/pricing.ts` — day-by-day price breakdown, easter high-season calculation, minimum 2-night floor
- `lib/booking/cancellation.ts` — fee calculation (low: 24h free window, high: 7 days; 50% after)
- `lib/booking/actions.ts` — server actions: `createBooking` (RPC `create_booking_with_cats`), `getUpcomingBookings` (RPC `get_bookings_for_availability`), `sendBookingRequestEmail`
- `lib/booking/wizardStorage.ts` — `sessionStorage` helpers for wizard state

**Date handling gotcha:** Always use local time (not `toISOString()`) when converting dates to `YYYY-MM-DD` strings — UTC shift causes off-by-one errors in CEST (UTC+2). Use the `localKey()` / `toLocalDateStr()` helpers.

**Pricing note:** Billing is per night: check-in day up to, but not including, check-out day (`calculatePriceBreakdown` loops `from` → `to` exclusive), with a minimum of 2 nights. Prices live in `PRICING_VERSIONS` (`lib/booking/types.ts`); the version is picked by the date the booking is created, and `booking.price` is a snapshot that is never recalculated.

**Booking is a request, not an instant confirmation.** Status starts as `pending`; admin confirms separately. A `booking_snapshots` table stores a point-in-time snapshot of owner + cat details at booking time.

### Cage inventory

| Type           | Count | Max cats |
|----------------|-------|----------|
| standard       | 14    | 2        |
| senior_comfort | 3     | 2        |
| suite          | 3     | 3        |

3 cats: suite (1 cage) or 2× standard split

### Admin panel (`app/admin/`, `lib/admin/`, `components/admin/`)

- Dashboard with stats, alerts, revenue chart
- Bookings table with search/filter/sort and PDF export (`@react-pdf/renderer`)
- Check-in/check-out with signature capture
- Health log and veterinary notes per cat
- Daily checklists (morning + evening routines)
- HMS registrations
- Cancellation overview with fee tracking
- §5 documentation export (per booking + annual bulk)

### Server actions pattern

Actions live in `actions/` (cat CRUD, auth) and `lib/*/actions.ts` (booking, admin, userBookings). All are `'use server'` files. Client components import and call them directly.

### Forms

Forms use `react-hook-form` + `zod` schemas (in `schemas/`). Validation schemas are shared between client-side validation and server-side parsing.

### Email

`lib/email/resend.ts` + `lib/email/templates/booking.ts`. Emails are sent inline in server actions; failures are caught and logged without blocking the primary operation.

### UI components

`components/ui/` contains shadcn/ui primitives. Domain-specific components are grouped under `components/admin/`, `components/booking/`, `components/landing/`, `components/userBookings/`, `components/navbar/`.

### Pricing / season logic

High season: 15 Jun–15 Aug, 20 Dec–2 Jan, and Easter week (Palm Sunday through Easter Monday). Easter range is computed dynamically per year via the Butcher algorithm (`getEasterSunday`).
