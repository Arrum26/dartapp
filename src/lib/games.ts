import type { Game, GameType } from '../data/types'
import { formatNumber } from './format'

export const GAME_TYPES: { value: GameType; label: string }[] = [
  { value: 'liga', label: 'Liga' },
  { value: 'turnier', label: 'Turnier' },
  { value: 'freundschaft', label: 'Freundschaftsspiel' },
  { value: 'training', label: 'Training' },
]

/** Den Spielmodus vom letzten Spiel vorschlagen */
export const lastMode = (games: Game[]) => [...games].sort((a, b) => b.date.localeCompare(a.date))[0]?.mode ?? '501'

export const gameTypeLabel = (t: GameType) => GAME_TYPES.find((g) => g.value === t)?.label ?? t

export type Outcome = 'win' | 'loss' | 'draw'

/** Sieg/Niederlage nach Sets, wenn vorhanden, sonst nach Legs */
export function outcome(g: Game): Outcome {
  const [a, b] = g.setsWon !== null && g.setsLost !== null ? [g.setsWon, g.setsLost] : [g.legsWon, g.legsLost]
  return a > b ? 'win' : a < b ? 'loss' : 'draw'
}

export const outcomeLabel: Record<Outcome, string> = { win: 'Sieg', loss: 'Niederlage', draw: 'Unentschieden' }
export const outcomeShort: Record<Outcome, string> = { win: 'S', loss: 'N', draw: 'U' }

/** "3:1 Sets · 12:7 Legs" oder "6:4 Legs" */
export function scoreText(g: Game): string {
  const legs = `${g.legsWon}:${g.legsLost} Legs`
  return g.setsWon !== null && g.setsLost !== null ? `${g.setsWon}:${g.setsLost} Sets · ${legs}` : legs
}

export const fmtAvg = (v: number) => formatNumber(v)
export const fmtPct = (v: number) => `${formatNumber(v)} %`
/** Unterschied zweier Quoten: Prozentpunkte */
export const fmtPts = (v: number) => `${formatNumber(v)} Pkt.`
