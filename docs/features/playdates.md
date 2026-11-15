---
title: Play dates (lekedager)
status: proposed
created: 2026-11-15
updated: 2026-11-15
branch: –
commits: []
migrations: [018 (planned)]
---

# Play dates (lekedager)

## Summary
Admin-hosted one-day events where customers' cats come to play. No cages. The
admin creates an event (date, time, price, capacity), and it shows on the
homepage only while it's published and the date hasn't passed. Customers sign up
with the same account, profile and cat requirements as for a stay.

## Context
Sign-ups need the same user and cat data as boarding, but the booking model
(`bookings`) is built around cages and date ranges. Many admin RPCs read
`bookings`, and several of them (`admin_get_all_bookings`,
`admin_get_revenue_stats`, …) aren't defined in this repo, so they can't safely
be changed to filter out a new booking type.

## Scope
- In: admin create/edit/publish/cancel events, public homepage banner + event
  page, sign-up with selection of existing cats, Min side overview + cancel, emails,
  admin participant list.
- Out: cages, multi-day events, online payment (unless decided otherwise).

## Data model / SQL
**Decision driver:** three separate tables, no changes to `bookings`, so existing
bookings and admin pages are unaffected.

```sql
playdate_events (
  id uuid pk, title text, description text,
  event_date date, start_time time, end_time time,       -- check end > start
  price_per_cat numeric(10,2) check >= 0,
  max_cats int check > 0, max_cats_per_owner int default 3,
  registration_deadline timestamptz null,
  status text check in ('draft','published','cancelled') default 'draft',
  created_by uuid, created_at, updated_at
)

playdate_registrations (
  id uuid pk, event_id → playdate_events (on delete restrict),
  user_id → auth.users,
  status text check in ('pending','confirmed','cancelled','waitlist'),
  num_cats int, price numeric (snapshot), notes text,
  snapshot jsonb (owner + cats at signup),
  cancelled_at, cancelled_by ('customer'|'admin'), created_at
)
-- unique (event_id, user_id) where status <> 'cancelled'

playdate_registration_cats (
  registration_id → playdate_registrations (on delete cascade),
  cat_id → cats (on delete restrict),
  pk (registration_id, cat_id)
)
```

**Public visibility:** `status = 'published' and event_date >= (now() at time zone 'Europe/Oslo')::date`.
Don't use `current_date` (UTC on Supabase).

**RLS:** read-only for clients. Published events are readable by anon/auth;
customers read their own registrations; admins read everything via `is_admin()`. No
insert/update/delete policies. All writes go through RPCs.

**RPCs** (SECURITY DEFINER, pinned `search_path`, `REVOKE … FROM PUBLIC`):

| RPC | Caller | Purpose |
|---|---|---|
| `get_public_playdates()` | anon + auth | upcoming published events + `spots_left` (no participant data) |
| `register_for_playdate(p_event_id, p_cat_ids, p_notes)` | auth | atomic sign-up, see below |
| `cancel_playdate_registration(p_id)` | auth | ownership + cancellation-window rule |
| `admin_upsert_playdate_event(...)` | admin | create/edit |
| `admin_set_playdate_event_status(id, status)` | admin | publish / unpublish / cancel |
| `admin_get_playdate_events()` | admin | list + counts + revenue |
| `admin_get_playdate_registrations(event_id)` | admin | participants, owner contact, cat health/behaviour |
| `admin_update_playdate_registration_status(id, status)` | admin | confirm / cancel / promote waitlist |

`register_for_playdate` does all of this in one transaction:
1. Checks `auth.uid()`.
2. Checks the event is published, not past, and before the deadline.
3. Checks every cat belongs to the caller.
4. Rejects a cat already in an active registration for this event.
5. Enforces `max_cats_per_owner`.
6. Locks the event row (`FOR UPDATE`) and checks capacity.
7. Computes the price in SQL (`price_per_cat × n`).
8. Inserts the registration and its cats, builds the snapshot from `users` + `cats`, and returns the id.

## UI
**Homepage:** `components/landing/PlaydateBanner.tsx` (async server component),
placed under `HeroSection`. It renders `null` when there are no events. When an
event exists it shows a card with date, time, price/cat, "X plasser igjen" and a
"Meld på" button. It uses a cached fetch (`revalidate: 3600`) and `revalidatePath('/')`
on every admin mutation, so the homepage stays static.

**`/lekedag/[id]`** (public): `notFound()` if the event is a draft, cancelled or past.
A single page, not a wizard:
1. Event info.
2. Logged out: inline login via the reused `AuthGateStep`.
3. Profile incomplete: link to the profile (same check as `/booking`).
4. `CatSelection` (max = `min(max_cats_per_owner, spots_left)`) + `AddCatDialog`.
5. Notes, price summary, submit, success state.

**Min side:** a "Lekedager" section in `/minside/bookinger` with a
`PlaydateRegistrationCard` and a cancel dialog.

**Admin:**
- Nav item "Lekedager" in the Bookinger group.
- `/admin/lekedager`: Kommende/Tidligere tabs, event cards with status and a capacity bar. "Ny lekedag" sheet (zod + react-hook-form).
- `/admin/lekedager/[id]`: edit/cancel, participant table with cat health flags (`aggression_risk`, `gets_along_with_cats`, `has_stress_issues`, vaccine date, sterilised), confirm/cancel buttons, print view.
- Dashboard alert for pending sign-ups.

**New modules:** `lib/playdates/{types,actions,adminActions,utils}.ts`,
`schemas/playdate{Event,Signup}Schema.ts`, `lib/email/templates/playdate.ts`.

## Affected existing code
| File | Change |
|---|---|
| `app/page.tsx` | add `<PlaydateBanner />` in Suspense |
| `components/admin/AdminNav.tsx` | one nav item (mobile nav shares `NAV_GROUPS`) |
| `app/minside/bookinger/page.tsx`, `components/userBookings/BookingTabs.tsx` | play-date section |
| `actions/cat/deleteCat.ts` | **required**: the active check must include play-date registrations, otherwise the FK restrict throws a raw error |
| `app/admin/page.tsx`, `components/admin/DashboardAlerts.tsx` | pending sign-up count |
| `lib/email/resend.ts` | new send functions |
| `app/sitemap.ts` | optional |
| `CLAUDE.md` | document the module |

## Not affected
`bookings`, `create_booking_with_cats`, `availability.ts`, `pricing.ts`,
`cancellation.ts`, cages, burstatus/burplassering, revenue RPC, §5 export, innsjekk.

## Edge cases
- Last spot taken by two people at once → handled by the row lock in `register_for_playdate`.
- Admin edits the price after sign-ups → existing registrations keep their snapshot price.
- Admin cancels the event → registrations cancelled + event-cancelled email.
- Homepage cache → a past event can stay visible for up to ~1h after midnight.
- Cat deleted while signed up → blocked by the `deleteCat` guard.

## Open questions
- [ ] Request (admin confirms) or instant confirmation while spots remain?
- [ ] Price per cat or per owner/household? Payment on-site or online?
- [ ] Full event: close sign-ups or offer a waitlist?
- [ ] Cancellation rule: free until X hours before? Fee after?
- [ ] Eligibility: block or warn for `aggression_risk`, "doesn't get along with cats",
      unsterilised cats, old vaccines? Or only show these to the admin?
- [ ] Can a cat that's boarding at the pensjonat that day join?
- [ ] Should play-date revenue count in the dashboard revenue, or be shown separately?
- [ ] Customer-facing name ("Lekedag"?), image per event, several events per day, recurring events?
- [ ] Do play dates need check-in/signature or §5 documentation, or is a participant list enough?

## Decisions
- 2026-11-15 – Separate tables instead of a `booking_type` on `bookings` (isolation from the opaque admin RPCs).

## Deviations from plan
–

## Verification
- Migration 018 with Rollback + Verification sections, applied manually in order.
- Verify RPCs as anon / customer / admin before building the UI.
- Walk through: create draft (not visible) → publish (visible on homepage) → sign up
  → full → cancel → date passes (hidden).

## Changelog
- 2026-11-15 – created from the planning session
