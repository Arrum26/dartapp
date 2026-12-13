const pad = (n: number) => String(n).padStart(2, '0')

/** Date → "2026-12-14" (lokale Zeit) */
export function toDateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Date → "19:30" */
export function toTimeKey(d: Date): string {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** "2026-12-14" → Date um 00:00 lokaler Zeit */
export function fromDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDays(d: Date, days: number): Date {
  const r = new Date(d)
  r.setDate(r.getDate() + days)
  return r
}

/** Montag 00:00 der Woche, in der `d` liegt */
export function startOfWeek(d: Date): Date {
  const r = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const offset = (r.getDay() + 6) % 7
  r.setDate(r.getDate() - offset)
  return r
}

/** ISO-Kalenderwoche */
export function isoWeek(d: Date): number {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
  const day = t.getUTCDay() || 7
  t.setUTCDate(t.getUTCDate() + 4 - day)
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1))
  return Math.ceil(((t.getTime() - yearStart.getTime()) / 86400000 + 1) / 7)
}

/* ---------- Monate ---------- */

/** Date oder ISO-Text → "2026-12" */
export function monthKey(d: Date | string): string {
  const date = typeof d === 'string' ? (d.length === 10 ? fromDateKey(d) : new Date(d)) : d
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`
}

export function shiftMonth(key: string, delta: number): string {
  const [y, m] = key.split('-').map(Number)
  const d = new Date(y, m - 1 + delta, 1)
  return monthKey(d)
}

/** Die `n` Monate bis einschließlich `endKey`, ältester zuerst */
export function monthsUntil(endKey: string, n: number): string[] {
  const list: string[] = []
  for (let i = n - 1; i >= 0; i--) list.push(shiftMonth(endKey, -i))
  return list
}

const longMonth = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric' })
const shortMonth = new Intl.DateTimeFormat('de-DE', { month: 'short' })

export function monthLabel(key: string): string {
  const [y, m] = key.split('-').map(Number)
  return longMonth.format(new Date(y, m - 1, 1))
}

/** "Dez." bzw. "Jan. 27" beim Jahreswechsel */
export function monthShort(key: string, withYear = false): string {
  const [y, m] = key.split('-').map(Number)
  const label = shortMonth.format(new Date(y, m - 1, 1))
  return withYear ? `${label} ${String(y).slice(2)}` : label
}

/* ---------- Zeiträume für Statistiken ---------- */

export type RangePreset = '30d' | '3m' | '12m' | 'all' | 'custom'

export const RANGE_PRESETS: { value: RangePreset; label: string }[] = [
  { value: '30d', label: 'Letzte 30 Tage' },
  { value: '3m', label: 'Letzte 3 Monate' },
  { value: '12m', label: 'Letzte 12 Monate' },
  { value: 'all', label: 'Alles' },
  { value: 'custom', label: 'Eigener Zeitraum' },
]

export interface DateRange {
  preset: RangePreset
  /** nur bei "custom": JJJJ-MM-TT */
  from: string
  to: string
}

/** Grenzen als Zeitstempel (inklusive). null = offen. */
export function rangeBounds(r: DateRange, now = new Date()): { from: number | null; to: number | null } {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  switch (r.preset) {
    case '30d':
      return { from: addDays(today, -29).getTime(), to: null }
    case '3m': {
      const d = new Date(today)
      d.setMonth(d.getMonth() - 3)
      return { from: d.getTime(), to: null }
    }
    case '12m': {
      const d = new Date(today)
      d.setFullYear(d.getFullYear() - 1)
      return { from: d.getTime(), to: null }
    }
    case 'custom':
      return {
        from: r.from ? fromDateKey(r.from).getTime() : null,
        to: r.to ? addDays(fromDateKey(r.to), 1).getTime() - 1 : null,
      }
    default:
      return { from: null, to: null }
  }
}

export function inRange(time: number, bounds: { from: number | null; to: number | null }): boolean {
  return (bounds.from === null || time >= bounds.from) && (bounds.to === null || time <= bounds.to)
}

const dayFormat = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })

export function formatDay(d: Date | string): string {
  const date = typeof d === 'string' ? (d.length === 10 ? fromDateKey(d) : new Date(d)) : d
  return dayFormat.format(date)
}
