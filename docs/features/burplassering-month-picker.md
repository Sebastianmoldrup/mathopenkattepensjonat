---
title: Burplassering month picker
status: shipped
created: 2026-11-12
updated: 2026-11-15
branch: –
commits: [08cacd6]
migrations: []
---

# Burplassering month picker

> Backfilled 2026-11-15 from the planning session of 2026-11-12.

## Summary
A "Velg måned" button on `/admin/burplassering` opens a popover with a year switcher
and a 3×4 month grid, so the admin can jump straight to a month instead of clicking
Forrige/Neste repeatedly.

## Data / requests
No DB changes. Picking a month sends the same date range as Forrige/Neste,
`refreshData(from)`, which makes 2 calls: `getCageAssignments` + `getUnassignedConfirmed`.

## Affected code
| File | Change |
|---|---|
| `components/admin/MonthPicker.tsx` | new: shadcn Popover, highlights the selected and current month, optional `markedMonths` dots |
| `components/admin/CageGrid.tsx` | `goToMonth()` shared by all navigation; `latestRequest` ref so late responses can't overwrite a newer month; `unassignedMonths` derived from the existing data |

## Not affected
`lib/admin/cageActions.ts`, RPCs, `app/admin/burplassering/page.tsx`.

## Possible follow-up
- Skip `getUnassignedConfirmed` when switching months (1 call instead of 2).

## Changelog
- 2026-11-15 – shipped (`08cacd6`)
