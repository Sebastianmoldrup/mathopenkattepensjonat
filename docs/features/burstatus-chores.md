---
title: Burstatus as a daily chores view
status: shipped
created: 2026-12-13
updated: 2026-12-14
branch: feat/burstatus-chores
commits: [91d64e9]
migrations: []
---

# Burstatus as a daily chores view

## Summary
`/admin/burstatus` is rebuilt around the question staff ask while doing the daily
rounds (cleaning, food, water): *which cages need what today?* Cages are grouped by
what happens to them that day: bytte, ut, inn, occupied. Free cages are collapsed at
the bottom.

## Context
The old page had two parts: a list of IN/OUT/swap events with confirmation
checkboxes, and a grid of every cage marked occupied or free. Staff had to combine
the two in their heads, and free cages took as much space as occupied ones. Now
that the booking popup holds the detailed information, burstatus only needs to be
short, glanceable information.

An earlier booking-centric redesign (branch `burstatus`, tip `feedebe`, never merged)
went the opposite direction. Its local branch was deleted on 2026-12-13; the remote
copy is untouched.

## Scope
- In: cage-centric sections, per-cage cards, summary counts, a warning for confirmed
  bookings with no cage that day, owner names opening the booking popup, "sjekket
  inn/ut" shown as info, day navigation (unchanged).
- Out: checkboxes (owner decision; the `cage_turnover_confirmations` table and RPCs
  stay in the database, unused by this page), overdue-checkout detection (see
  Open questions), any DB change.

## Classification (per physical cage, for date D)
Each booking's cage segment covering D gets a role:

| Role | Condition |
|---|---|
| `in` | segment starts on D |
| `out` | segment ends on D |
| `inout` | starts and ends on D |
| `stay` | started before D, ends after D |

An `in`/`out` is a **move** (not a real arrival/departure) when the same booking has
an adjoining segment in another cage. Moves are shown as "fra bur X" / "flytter til
bur X".

The cage's section, with the first matching rule winning:
1. **Bytte**: one booking leaves (`out`/`inout`) and a *different* booking arrives (`in`/`inout`).
2. **Ut**: something leaves, and no one else arrives.
3. **Inn**: something arrives, and no one leaves.
4. **Opptatt**: only `stay`.
5. **Ledig**: no segment covers D.

## Data
No new queries or RPCs:
- `getCageAssignments(D-1, D+1)`: segments with cage_id, section, owner, cats (confirmed only).
- `adminGetCheckinCheckoutByDate(D)`: the day's IN/OUT events for confirmed **and
  completed** bookings, with times, checked-in/out flags and each booking's segments.
  Segments from here are merged in (deduped on booking + cage + dates), so a booking
  marked completed at checkout still shows under "Ut i dag".
- `cages` table: all cages, for Ledig and ordering.
- `getUnassignedConfirmed()`, filtered to bookings covering D, drives the warning.
  It only catches bookings with no cage at all; a booking assigned for only part of
  its stay isn't flagged.
- `adminGetBookingById(id)`: on owner tap, as innsjekk does.

Cage numbers use the global 1–26 numbering, moved from `OccupancyCalendar.tsx` to a
shared `lib/admin/cageLabels.ts` so both pages use the same function.

## UI
- Header: date, ‹ Forrige · date · I dag · Neste › (unchanged).
- Summary chips: Bytte · Ut · Inn · Opptatt · Ledig.
- Warning box (amber) if confirmed bookings have no cage on D, linking to /admin/burplassering.
- Sections in work order, empty sections hidden:
  - **Bytte i dag** (orange), **Ut i dag** (blue), **Inn i dag** (green): one card per cage.
    The big cage number, then a line per occupant: role badge, **cat names** (most
    prominent), owner (tappable → popup), time, "sjekket inn/ut ✓", move note.
  - **Opptatt** (neutral): compact chips, `Bur 7 · Mons, Pus`, tap → popup.
  - **Ledig (n)**: collapsed `<details>` with the free cage numbers.
- Mobile-first: one column on phones, 2–3 on wider screens.

## Affected code
| File | Change |
|---|---|
| `components/admin/BurstatusClient.tsx` | rewritten (UI only) |
| `lib/admin/burstatus.ts` | new: pure classification (`buildCageCards`), no React/server code |
| `app/admin/burstatus/page.tsx` | also loads unassigned bookings; confirmations removed |
| `lib/admin/cageLabels.ts` | new: shared global cage number + section labels |
| `components/admin/OccupancyCalendar.tsx` | imports the shared helper instead of its local copy |

## Not affected
Burplassering, innsjekk, kalender behaviour, the confirmation table/RPCs (left in
place), all customer pages.

## Edge cases
- A booking marked completed on its checkout day: still under Ut (via the innsjekk data).
- A mid-stay move: OUT on the old cage, IN on the new one, labelled as a move. It isn't a "bytte" unless another booking arrives in the old cage.
- One booking split across 2 cages: appears on both cages.
- Two bookings overlapping in one cage (a double assignment): the cage shows all occupants in the highest-priority section, so the conflict is visible rather than hidden.
- An entry segment whose label isn't in the `cages` table: shown with its raw label, sorted last.
- The `cages` table has a 5th section, `other`: the "Uten bur" placeholder slots
  ("Uten bur", "Uten bur 2" … "Uten bur 10") burplassering uses for cats without a
  physical cage. They have no global number and are shown by name. They're excluded
  from Ledig and the free count, but still listed if a cat is placed in one.
- **Cage numbering is label-based** (`resolveCageSection` in `lib/admin/cageLabels.ts`).
  Some live rows' `section` values don't match the expected keys: the owner saw
  "Bur NaN" for Bur 1–7 while 8+ were correct (2026-12-13). The section is now read
  from the label prefix (the same labels burplassering hardcodes), with the column as a
  fallback, and the result is never NaN. The underlying data could still be cleaned up
  (see Open questions).
- Pending/waitlist bookings never appear (only confirmed/completed have cages).
- Popups across navigation (`cacheComponents` keeps hidden pages alive): **fixed
  2026-12-13 for all admin popups.** Before the fix, an open popup stayed visible on top
  of the next page (it's portalled outside the hidden page) and was still open on return.
  - `components/ui/hide-while-inactive.tsx`, inside Dialog/Sheet content and overlay,
    hides the popup's DOM the moment its page is hidden.
  - `lib/hooks/useCloseOnHide.ts` resets the open state, used in BookingsTable,
    CheckinCheckoutClient, OccupancyCalendar, BurstatusClient, UsersTable,
    SjekklisteClient and BookingDetailDialog (status-confirm + cat sheet).
  - Verified in the browser on burstatus, innsjekk, bookinger, brukere and kalender:
    hidden while away, page clickable, closed on return, and it can be reopened.
  - An unsaved, half-ticked check-in checklist is dropped on navigation, same as
    leaving the page.
- Rapid date changes: each load is numbered, and only the latest response is applied.
- "Today" is computed in Oslo time (`osloToday()`) on the server and the client. The
  server runs in UTC, so between 00:00 and 01:00/02:00 it used to open yesterday.
- The unassigned-cage warning is refetched with every day load, when the tab or phone
  comes back to the foreground, and when returning to the page.

## Open questions
- [ ] **Inconsistent `cages.section` values:** some rows (apparently Standard 1–7)
      don't use the standard keys. The display is now robust to this, but other code
      keyed on section (e.g. `admin_get_free_cages`, burplassering sorting) could be
      affected. Check in the Supabase table editor and normalise if so.
- [ ] **Overdue checkouts:** a cage whose stay has ended but was never checked out
      looks free here. `admin_get_overdue_checkouts` (migration 007) exists, but nothing
      in the app uses it, and whether it's applied in production is unconfirmed. Add a
      warning once that's verified?

## Decisions
- 2026-12-13 – Cage-centric chores view, replacing the unmerged booking-centric `burstatus` branch.
- 2026-12-13 – No checkboxes: the page is short glanceable info only.
- 2026-12-13 – Free cages collapsed at the bottom.

## Deviations from plan
- 2026-12-13 – Classification was extracted to `lib/admin/burstatus.ts` so it could be
  tested without the UI.

## Verification
- Browser (Claude in Chrome, localhost, read-only) 2026-12-13: 13 Dec cross-checked against
  innsjekk (all IN/OUT, times, check-out flags, bytte in Bur 9, unassigned warning correct;
  the "same owner OUT and unassigned IN" case was two back-to-back bookings, not a bug);
  14 Dec identical by navigation and direct load; no console errors; 500px width with no
  horizontal overflow; popup navigation test on 5 pages (see Edge cases).
- `osloToday()` was tested with TZ=UTC around midnight in winter and summer time.
- `tsc`, lint on changed files, `pnpm build`: pass (2026-12-13).
- `buildCageCards` was tested standalone with 14 synthetic cases: stay, real in/out with
  times, bytte, a move (old/new cage), a move into a vacated cage (= bytte), a split
  booking, a one-day segment, a future booking, a completed booking from entries only,
  an unknown label, dedupe across sources, and sort order. All pass. The script isn't in
  the repo (there's no test suite).
- On the phone via LAN: today and a few days with known arrivals, departures and moves;
  compare against /admin/innsjekk and /admin/kalender for the same date.

## Changelog
- 2026-12-13 – created
- 2026-12-13 – fixes: popup across navigation (all admin), latest-request guard, Oslo
  "today", refreshing the unassigned warning, "Uten bur" chip width; removed the unused
  `lib/admin/cageStatusActions.ts`
- 2026-12-13 – fix: "Bur NaN": `other` ("Uten bur") section added, and numbering
  switched to label-based because some rows have unexpected `section` values
