import type { YearEntry, YearEntryKind } from '../data/types'
import { formatNumber } from './format'

/** Shortlegs: höchstens so viele Darts */
export const SHORTLEG_MAX_DARTS = 18

export const YEAR_KIND_LABELS: Record<YearEntryKind, string> = {
  score180: '180er',
  score162: '162–177',
  highFinish: 'Highfinish',
  shortLeg: 'Shortleg',
}

/** Kurztext eines Eintrags, z. B. "180er × 2", "Highfinish 121" oder "Shortleg mit 15 Darts" */
export function describeYearEntry(e: YearEntry): string {
  switch (e.kind) {
    case 'score180':
    case 'score162':
      return e.value === 1 ? YEAR_KIND_LABELS[e.kind] : `${YEAR_KIND_LABELS[e.kind]} × ${formatNumber(e.value)}`
    case 'highFinish':
      return `Highfinish ${e.value}`
    case 'shortLeg':
      return `Shortleg mit ${e.value} Darts`
  }
}

/** Jahr eines Eintrags, z. B. 2027 */
export const yearOf = (e: YearEntry) => Number(e.date.slice(0, 4))

/** Anzahl eines Typs: Highscores zählen mit ihrer Anzahl, alles andere einzeln */
export function countOf(entries: YearEntry[], kind: YearEntryKind): number {
  return entries
    .filter((e) => e.kind === kind)
    .reduce((s, e) => s + (kind === 'score180' || kind === 'score162' ? e.value : 1), 0)
}
