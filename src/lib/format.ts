import { segmentDarts } from '../data/exercises'
import type { ExerciseDef, ExerciseParams, ResultEntry } from '../data/types'

/** 75 → "1:15", 3725 → "1:02:05" */
export function formatDuration(totalSec: number): string {
  const sec = Math.max(0, Math.floor(totalSec))
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  const ss = String(s).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

const dateFormat = new Intl.DateTimeFormat('de-DE', {
  weekday: 'short',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
})

export function formatDateTime(iso: string): string {
  return dateFormat.format(new Date(iso))
}

const numberFormat = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 })

export function formatNumber(n: number): string {
  return numberFormat.format(n)
}

/** Ergebnis mit Einheit, z. B. "412 Punkte", "75 %", "12 Treffer (40 %)" oder "7 von 12 (58,3 %)". */
export function formatResult(ex: ExerciseDef, entry: ResultEntry & { params?: ExerciseParams }, params?: ExerciseParams): string {
  const { value, attempts } = entry
  switch (ex.result.kind) {
    case 'ratio':
      return attempts ? `${formatNumber(value)} von ${formatNumber(attempts)} (${formatNumber((value / attempts) * 100)} %)` : formatNumber(value)
    case 'number':
      return formatNumber(value)
    case 'winloss':
      return value === 1 ? 'Gewonnen' : 'Verloren'
    case 'percent':
      return `${formatNumber(value)} %`
    case 'hits': {
      const darts = segmentDarts(ex, params ?? entry.params ?? {})
      const hits = `${formatNumber(value)} Treffer`
      return darts ? `${hits} (${formatNumber((value / darts) * 100)} %)` : hits
    }
    default:
      return `${formatNumber(value)} ${value === 1 ? 'Punkt' : 'Punkte'}`
  }
}

/** "1.234,5" oder "12,5" → Zahl; null bei ungültiger Eingabe. */
export function parseNumber(input: string): number | null {
  const cleaned = input.trim().replace(/\s/g, '').replace(',', '.')
  if (cleaned === '' || !/^-?\d+(\.\d+)?$/.test(cleaned)) return null
  return Number(cleaned)
}
