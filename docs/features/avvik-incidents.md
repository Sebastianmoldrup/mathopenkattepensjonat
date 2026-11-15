---
title: Avvik (incident reports)
status: shipped
created: 2026-09-13
updated: 2026-11-15
branch: –
commits: [9f56182, 273c800]
migrations: ["010", "012", "014"]
---

# Avvik (incident reports)

> Backfilled 2026-11-15 from the planning session of 2026-09-13.

## Summary
`/admin/avvik` gives the admin a one-off narrative report tied to a booking and to
one, several or all of its cats. It records what happened, what was done, and follow-up actions.

## Context
This is separate from `HealthLog`, which is a structured daily checklist. Avvik came
out of the booking-card redesign: rather than cramming more health info onto the
mobile cards, incidents got their own flow.

## Data model / SQL
- **010:** `incidents` (booking_id → bookings on delete cascade, what_happened,
  actions_taken, follow_up, created_by) and `incident_cats` (incident_id, cat_id). RLS
  is enabled with no client policies. RPCs `admin_create_incident`,
  `admin_get_incidents_for_booking`, guarded by `is_admin()`.
- **012:** incident date can be chosen (it can be logged the next day), plus an overview RPC.
- **014:** editing an incident.

## UI
- `BookingsTable.tsx` reused with `mode="incidents"`: clicking a row opens
  `IncidentFormDialog` instead of `BookingDetailDialog`.
- `IncidentFormDialog.tsx`: per-cat checkboxes plus "Alle katter", three fields, and
  existing incidents loaded lazily when the dialog opens.
- `IncidentsOverview.tsx`: sort by year/month.
- Nav item in the Bookinger group.

## Decisions
- 2026-09-13 – Incident data is not fetched up front for every row; it loads when a dialog opens.
- 2026-09-14 – Incident date is chosen by the admin and isn't locked to `created_at`.
- 2026-09-27 – The avvik table shows **confirmed bookings only**.

## Deviations from plan
- Not in the original plan: date picker, edit, year/month overview, confirmed-only filter.

## Changelog
- 2026-09-13 – shipped (`9f56182`)
- 2026-09-27 – edit + confirmed-only + date (`273c800`)
