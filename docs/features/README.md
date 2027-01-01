# Feature design docs

One markdown file per feature: the plan written before building, kept up to date
while building, and corrected after shipping so it describes what actually exists.

## Method

1. **Plan** – copy `_TEMPLATE.md` to `<feature-slug>.md` (kebab-case, no date in the
   filename: the doc lives on, the dates go in the frontmatter). Set `status: proposed`.
2. **Decide** – answer the open questions. Move each answer into **Decisions** with
   the date. Set `status: planned`.
3. **Build** – set `status: in-progress` and fill in `branch`. When the build has to
   differ from the plan, write it under **Deviations from plan** (don't silently
   rewrite the plan text; the reason it changed is the useful part).
4. **Ship** – set `status: shipped`, add the commit hash(es) and migration numbers,
   and fix **Affected files** to match the real diff.
5. **Change later** – a follow-up to a shipped feature gets a dated entry under
   **Changelog** in the same doc, not a new doc, unless it's really a new feature.

Status values: `proposed` · `planned` · `in-progress` · `shipped` · `parked` · `abandoned`

## What does NOT go here

- Bug investigations: `FIXLOG.md` (local, gitignored).
- Security findings / exploit narratives: `supabase/SECURITY_FIXES.md` (gitignored).
- SQL itself: `supabase/manual-migrations/NNN_*.sql` (gitignored). Docs reference
  migrations by number and may show a schema sketch, never the full applied SQL.

These docs are committed, so keep them free of customer data and secrets.

## Index

| Feature | Status | Shipped | Migrations |
|---|---|---|---|
| [Avbestillinger: daily view](avbestillinger-daily.md) | in-progress | – | 019 (not applied) |
| [Burstatus chores view](burstatus-chores.md) | shipped | `91d64e9` 2026-12-13 | – |
| [Play dates (lekedager)](playdates.md) | proposed | – | 018 (planned) |
| [Waitlist cleanup](waitlist-cleanup.md) | in-progress | – | 017 |
| [Burplassering month picker](burplassering-month-picker.md) | shipped | `08cacd6` 2026-11-15 | – |
| [Versioned pricing](versioned-pricing.md) | shipped | `afe34e7` 2026-10-16, new prices 2027-01-01 | – |
| [Avvik (incident reports)](avvik-incidents.md) | shipped | `9f56182` 2026-09-13 | 010, 012, 014 |
| [Drop-off / pickup time](dropoff-pickup-time.md) | shipped | `9f56182` 2026-09-13 | 009, 011, 013, 015 |
| [Login: unregistered-email prompt](login-unregistered-email.md) | shipped | `cd7d38d` 2026-09-13 | 008 |
