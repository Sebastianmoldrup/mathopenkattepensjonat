import type { CageSection } from './cageActions'

// Physical cages are numbered globally 1-max across the whole building, not
// restarting per section (confirmed by the owner: Standard 1-14, Senior &
// Komfort 15-17, Suite 18-20, Utebur 21+) -- this is purely a display
// concern for staff walking the building, the underlying `cages` table
// still stores per-section labels ("Suite 2") and numbers. Deliberately
// NOT touching that table or burplassering's cage matching (which keys off
// the raw label string) -- this offset is display-only, translating the
// label's trailing local number at render time.
// 'other' ("Uten bur" placeholder slots) is deliberately absent: those
// aren't physical cages and get no global number.
const CAGE_SECTION_OFFSET: Partial<Record<CageSection, number>> = {
  standard: 0,
  senior_comfort: 14,
  suite: 17,
  outdoor: 20,
}

export const CAGE_SECTION_ORDER: CageSection[] = [
  'standard',
  'senior_comfort',
  'suite',
  'outdoor',
  'other',
]

export const CAGE_SECTION_LABELS: Record<CageSection, string> = {
  standard: 'Standard',
  senior_comfort: 'Senior & Komfort',
  suite: 'Suite',
  outdoor: 'Utebur',
  other: 'Uten bur',
}

// The section is read from the LABEL first ("Standard 3", "Senior & Komfort
// 1", "Suite 2", "Utebur 5", "Uten bur 2" -- the exact labels burplassering
// hardcodes and matches on), and the `section` column only as a fallback:
// some live rows' section values don't match the expected keys, which
// showed up as "Bur NaN" on burstatus (2026-12-13). Order matters: "Uten
// bur" must be tested before anything else that could match it.
const LABEL_SECTIONS: [RegExp, CageSection][] = [
  [/^uten\s*bur\b/i, 'other'],
  [/^standard\b/i, 'standard'],
  [/^senior/i, 'senior_comfort'],
  [/^s\s*&\s*k\b/i, 'senior_comfort'],
  [/^suite\b/i, 'suite'],
  [/^utebur\b/i, 'outdoor'],
]

/** Section implied by the cage label, else the given section, else null. */
export function resolveCageSection(
  label: string,
  section?: CageSection | string | null
): CageSection | null {
  const trimmed = label.trim()
  for (const [re, s] of LABEL_SECTIONS) if (re.test(trimmed)) return s
  return section && section in CAGE_SECTION_LABELS
    ? (section as CageSection)
    : null
}

/** Real, physical cages -- excludes the "Uten bur" placeholder slots. */
export function isPhysicalCage(
  label: string,
  section?: CageSection | string | null
): boolean {
  return resolveCageSection(label, section) !== 'other'
}

/** Global cage number (e.g. "Suite 2" -> 19), or null when there isn't a
 * sensible one (placeholder slot, unknown section, no trailing number) --
 * never NaN. */
export function globalCageNumber(
  label: string,
  section?: CageSection | string | null
): number | null {
  const resolved = resolveCageSection(label, section)
  const offset = resolved ? CAGE_SECTION_OFFSET[resolved] : undefined
  if (offset === undefined) return null
  const match = label.trim().match(/(\d+)$/)
  if (!match) return null
  return Number(match[1]) + offset
}

/** "Bur 19" for "Suite 2". Falls back to the raw label rather than showing
 * a wrong number if a label ever doesn't match the expected pattern. */
export function toGlobalCageLabel(
  label: string,
  section?: CageSection | string | null
): string {
  const n = globalCageNumber(label, section)
  return n === null ? label : `Bur ${n}`
}
