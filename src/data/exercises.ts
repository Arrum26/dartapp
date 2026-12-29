import { mean } from '../lib/stats'
import type { ExerciseDef, ParamDef, ExerciseParams, ParamOption, ResultEntry, TrainingItem } from './types'

function numberOptions(from: number, to: number): ParamOption[] {
  const options: ParamOption[] = []
  for (let n = from; n <= to; n++) options.push({ value: String(n), label: String(n) })
  return options
}

const segmentOptions: ParamOption[] = [...numberOptions(1, 20), { value: '25', label: 'Bull' }]

/**
 * Umfang einer Übung: entweder eine Zahl von Aufnahmen ("a20") oder eine Zeit in Minuten ("t10").
 */
function limitOptions(rounds: number[], minutes: number[]): ParamOption[] {
  return [
    ...rounds.map((n) => ({ value: `a${n}`, label: `${n} Aufnahmen` })),
    ...minutes.map((m) => ({ value: `t${m}`, label: `${m} min` })),
  ]
}

/** Minuten, wenn als Umfang eine Zeit gewählt ist, sonst null */
function limitMinutes(p: ExerciseParams): number | null {
  return p.limit?.startsWith('t') ? Number(p.limit.slice(1)) : null
}

/** Aufnahmen, wenn als Umfang eine Zahl von Aufnahmen gewählt ist, sonst null */
function limitRounds(p: ExerciseParams): number | null {
  return p.limit?.startsWith('a') ? Number(p.limit.slice(1)) : null
}

/** Geworfene Darts, wenn als Umfang Aufnahmen gewählt sind, sonst null */
function limitDarts(p: ExerciseParams): number | null {
  const r = limitRounds(p)
  return r === null ? null : r * 3
}

/** "20 Aufnahmen" oder "10 min" */
function limitLabel(p: ExerciseParams): string | null {
  const r = limitRounds(p)
  if (r !== null) return `${r} Aufnahmen`
  const m = limitMinutes(p)
  return m === null ? null : `${m} min`
}

const limitSeconds = (p: ExerciseParams) => {
  const m = limitMinutes(p)
  return m === null ? null : m * 60
}

export const EXERCISES: ExerciseDef[] = [
  {
    // Die Kennung "scoring20" bleibt, damit ältere Einträge (früher "Scoring 20 Aufnahmen") dazugehören.
    id: 'scoring20',
    name: 'Power-Scoring',
    splitStats: true,
    params: [
      { key: 'target', label: 'Zielfeld', options: numberOptions(15, 20), defaultValue: '20' },
      {
        key: 'limit',
        label: 'Umfang',
        options: limitOptions([10, 15, 20, 25, 30], [5, 10, 15, 20]),
        defaultValue: 'a20',
        display: 'valueOnly',
        summary: 'Aufnahmen oder Zeit',
      },
    ],
    // Früher waren es immer 20 Aufnahmen.
    legacyParams: { limit: 'a20' },
    targetSecFromParams: limitSeconds,
    result: { kind: 'points', label: 'Punktzahl', min: 0, max: 10000 },
  },
  {
    id: 'halveit',
    name: 'Halve It',
    params: [],
    result: { kind: 'points', label: 'Punktzahl', min: 0 },
  },
  {
    id: 'atc',
    name: 'Around the Clock',
    splitStats: true,
    params: [
      {
        key: 'mode',
        label: 'Variante',
        display: 'valueOnly',
        options: [
          { value: 'single', label: 'Single' },
          { value: 'double', label: 'Doppel' },
          { value: 'triple', label: 'Triple' },
        ],
      },
    ],
    result: { kind: 'percent', label: 'Trefferquote in %', min: 0, max: 100, allowDecimals: true },
  },
  {
    id: 'jdc',
    name: 'JDC Challenge',
    params: [],
    result: { kind: 'points', label: 'Punktzahl', min: 0 },
  },
  {
    id: 'shanghai',
    name: 'Shanghai',
    params: [],
    result: { kind: 'points', label: 'Punktzahl', min: 0 },
  },
  {
    id: 'bobs27',
    name: 'Bob´s 27',
    params: [],
    // Bei Bob's 27 kann die Punktzahl auch negativ werden.
    result: { kind: 'points', label: 'Punktzahl', min: -10000 },
  },
  {
    id: 'segment',
    name: 'Segment Übung',
    splitStats: true,
    params: [
      {
        key: 'ring',
        label: 'Ring',
        options: [
          { value: 'double', label: 'Doppel' },
          { value: 'triple', label: 'Triple' },
        ],
      },
      { key: 'segment', label: 'Feld', options: segmentOptions, defaultValue: '20' },
      {
        key: 'limit',
        label: 'Umfang',
        options: limitOptions([10, 15, 20, 25, 30], [10, 15, 20]),
        defaultValue: 'a10',
        display: 'valueOnly',
        summary: 'Aufnahmen oder Zeit',
      },
    ],
    // Ältere Einträge hatten immer 10 Aufnahmen (30 Darts).
    legacyParams: { limit: 'a10' },
    targetSecFromParams: limitSeconds,
    result: { kind: 'hits', label: 'Treffer', min: 0, maxFromParams: limitDarts },
    validate: (p) =>
      p.ring === 'triple' && p.segment === '25' ? 'Ein Triple-Bull gibt es nicht. Wähle Doppel für das Bullseye.' : null,
    formatParams: (p) => {
      const field = p.segment === '25' ? 'Bullseye' : `${p.ring === 'triple' ? 'T' : 'D'}${p.segment}`
      const limit = limitLabel(p)
      return limit ? `${field}, ${limit}` : field
    },
  },
  {
    // Bull werfen: Single Bull = 1 Punkt, Doppelbull = 2 Punkte; eingetragen wird die Summe.
    id: 'bull',
    name: 'Bull werfen',
    splitStats: true,
    note: 'Single Bull zählt 1 Punkt, Doppelbull 2 Punkte. Trage die Summe ein.',
    params: [
      {
        key: 'limit',
        label: 'Umfang',
        options: limitOptions([10, 15, 20, 25, 30], [5, 10, 15, 20]),
        defaultValue: 'a10',
        display: 'valueOnly',
        summary: 'Aufnahmen oder Zeit',
      },
    ],
    targetSecFromParams: limitSeconds,
    result: {
      kind: 'points',
      label: 'Punkte',
      min: 0,
      maxFromParams: (p) => {
        const darts = limitDarts(p)
        return darts === null ? null : darts * 2
      },
    },
  },
  {
    // 121: Mit 2, 3 oder 4 Aufnahmen pro Zahl von 121 aufwärts checken; eingetragen wird die erreichte Zahl.
    id: 'onetwentyone',
    name: '121',
    splitStats: true,
    params: [
      {
        key: 'rounds',
        label: 'Aufnahmen',
        options: ['2', '3', '4'].map((v) => ({ value: v, label: v })),
        defaultValue: '3',
        display: 'valueFirst',
      },
    ],
    result: { kind: 'number', label: 'Erreichte Zahl', min: 121, max: 170 },
  },
  {
    // Cricket gegen Bot (mit Stärke) oder Spieler; eingetragen wird gewonnen oder verloren.
    id: 'cricket',
    name: 'Cricket',
    splitStats: true,
    params: [
      {
        key: 'opponent',
        label: 'Gegner',
        options: [
          { value: 'bot', label: 'Bot' },
          { value: 'player', label: 'Spieler' },
        ],
      },
      {
        key: 'strength',
        label: 'Stärke des Bots',
        options: ['45', '50', '55', '60', '65'].map((v) => ({ value: v, label: `${v}er Average` })),
        defaultValue: '55',
        summary: 'Bot-Stärke 45er–65er',
        showIf: (p) => p.opponent === 'bot',
      },
    ],
    formatParams: (p) => (p.opponent === 'bot' ? `gegen Bot (${p.strength}er Average)` : 'gegen Spieler'),
    result: { kind: 'winloss', label: 'Gewonnen / verloren', min: 0, max: 1 },
  },
  {
    id: 'checkoutking',
    name: 'Checkout-König',
    splitStats: true,
    params: [
      {
        key: 'rounds',
        label: 'Aufnahmen',
        options: ['1', '2', '3', '4'].map((v) => ({ value: v, label: v })),
        defaultValue: '3',
        display: 'valueFirst',
      },
    ],
    // Ältere Einträge hatten noch keine Auswahl der Aufnahmen.
    legacyParams: { rounds: '-' },
    formatParams: (p) =>
      p.rounds === '-' ? 'ohne Angabe der Aufnahmen' : `${p.rounds} ${p.rounds === '1' ? 'Aufnahme' : 'Aufnahmen'}`,
    result: { kind: 'ratio', label: 'Geschafft', min: 0, max: 999 },
  },
  {
    id: 'standardfinish',
    name: 'Standard Finishing',
    splitStats: true,
    params: [
      {
        key: 'target',
        label: 'Finish',
        options: ['40', '36', '32', '50'].map((v) => ({ value: v, label: v })),
        summary: 'Finish 40, 36, 32 oder 50',
      },
      {
        key: 'limit',
        label: 'Umfang',
        options: limitOptions([10, 20, 30], [5, 10, 15]),
        defaultValue: 'a10',
        display: 'valueOnly',
        summary: 'Aufnahmen oder Zeit',
      },
    ],
    targetSecFromParams: limitSeconds,
    // Bei Aufnahmen stehen die Versuche fest, bei Zeit trägt man sie selbst ein.
    result: { kind: 'ratio', label: 'Geschafft', min: 0, max: 999, fixedAttempts: limitRounds },
  },
]

/** Höchstwert des Ergebnisses für diese Auswahl; undefined = keine Grenze */
export function resultMax(ex: ExerciseDef, params: ExerciseParams): number | undefined {
  if (ex.result.maxFromParams) return ex.result.maxFromParams(normalizeParams(ex, params)) ?? undefined
  return ex.result.max
}

/** Geworfene Darts bei der Segment Übung (nur wenn Aufnahmen gewählt sind) */
export function segmentDarts(ex: ExerciseDef, params: ExerciseParams): number | null {
  return ex.result.kind === 'hits' ? limitDarts(normalizeParams(ex, params)) : null
}

/** Kennung für eine Pause im Training (keine Übung, kein Ergebnis) */
export const PAUSE_ID = 'pause'

export const isPause = (item: Pick<TrainingItem, 'exerciseId'>) => item.exerciseId === PAUSE_ID

/** Kennung für ein Spiel im Training (wird wie unter Spiele eingetragen) */
export const GAME_ID = 'game'

export const isGame = (item: Pick<TrainingItem, 'exerciseId'>) => item.exerciseId === GAME_ID

/** Pause oder Spiel: Schritte ohne Übungsergebnis */
export const isSpecialItem = (item: Pick<TrainingItem, 'exerciseId'>) => isPause(item) || isGame(item)

/** "2 Übungen · 1 Spiel · 1 Pause" */
export function describeSteps(items: Pick<TrainingItem, 'exerciseId'>[]): string {
  const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`
  const games = items.filter(isGame).length
  const pauses = items.filter(isPause).length
  const exercises = items.length - games - pauses
  const parts = [n(exercises, 'Übung', 'Übungen')]
  if (games) parts.push(n(games, 'Spiel', 'Spiele'))
  if (pauses) parts.push(n(pauses, 'Pause', 'Pausen'))
  return parts.join(' · ')
}

/** Schritte eines gespeicherten Trainings: Unbekannte Übungen fallen weg, neue Auswahlfelder bekommen ihren Standardwert. */
export function usableItems(items: TrainingItem[]): TrainingItem[] {
  return items.filter(isKnownItem).map((i) => {
    const ex = isSpecialItem(i) ? undefined : getExercise(i.exerciseId)
    return ex ? { ...i, params: { ...defaultParams(ex), ...i.params } } : i
  })
}

/** Gehört der Schritt noch in ein Training? (Pause oder Übung, die es noch gibt) */
export const isKnownItem = (item: Pick<TrainingItem, 'exerciseId'>) => isSpecialItem(item) || getExercise(item.exerciseId) !== undefined

export function getExercise(id: string): ExerciseDef | undefined {
  return EXERCISES.find((e) => e.id === id)
}

export function defaultParams(ex: ExerciseDef): ExerciseParams {
  const params: ExerciseParams = {}
  for (const p of ex.params) params[p.key] = p.defaultValue ?? p.options[0].value
  return params
}

/** Auswahl eines Eintrags, ergänzt um Werte, die ältere Einträge noch nicht hatten */
export function normalizeParams(ex: ExerciseDef, params: ExerciseParams): ExerciseParams {
  return ex.legacyParams ? { ...ex.legacyParams, ...params } : params
}

/** Wird diese Auswahl bei den übrigen gewählten Werten angezeigt? */
export function paramVisible(p: ParamDef, params: ExerciseParams): boolean {
  return p.showIf ? p.showIf(params) : true
}

/** Kurztext der gewählten Optionen, z. B. "Zielfeld 20" oder "T20". */
export function describeParams(ex: ExerciseDef, rawParams: ExerciseParams): string {
  const params = normalizeParams(ex, rawParams)
  if (ex.formatParams) return ex.formatParams(params)
  return ex.params
    .filter((p) => paramVisible(p, params))
    .map((p) => {
      const label = p.options.find((o) => o.value === params[p.key])?.label ?? params[p.key]
      if (p.display === 'valueOnly') return label
      if (p.display === 'valueFirst') return `${label} ${p.label}`
      return `${p.label} ${label}`
    })
    .join(', ')
}

/**
 * Schlüssel für die Statistik: Bei getrennt ausgewerteten Übungen die Auswahl
 * (z. B. "double|16"), sonst leer, damit alle Varianten zusammenzählen.
 */
export function variantKey(ex: ExerciseDef, rawParams: ExerciseParams): string {
  const params = normalizeParams(ex, rawParams)
  return ex.splitStats ? ex.params.map((p) => (paramVisible(p, params) ? (params[p.key] ?? '') : '')).join('|') : ''
}

/** Auswahl zurück aus dem Statistik-Schlüssel */
export function paramsFromVariant(ex: ExerciseDef, key: string): ExerciseParams {
  const values = key.split('|')
  const params: ExerciseParams = {}
  ex.params.forEach((p, i) => (params[p.key] = values[i] ?? ''))
  return params
}

/** Was man vorher auswählt und am Ende einträgt, für die Übersicht. */
export function describeExercise(ex: ExerciseDef): string {
  const before = ex.params.length
    ? ex.params
        .map((p) => {
          if (p.summary) return p.summary
          const first = p.options[0].label
          const last = p.options[p.options.length - 1].label
          return p.options.length > 3 ? `${p.label} ${first}–${last}` : p.options.map((o) => o.label).join('/')
        })
        .join(' · ')
    : 'Keine Auswahl'
  return `${before} → ${ex.result.kind === 'ratio' ? 'geschafft / versucht' : ex.result.label}`
}

/** Kennzahl eines Eintrags für die Statistik: bei "ratio" die Quote in %, sonst der Wert */
export function metricOf(ex: ExerciseDef, r: ResultEntry): number | null {
  if (ex.result.kind === 'winloss') return r.value * 100
  if (ex.result.kind !== 'ratio') return r.value
  return r.attempts ? (r.value / r.attempts) * 100 : null
}

/**
 * Zusammenfassung mehrerer Einträge: bei "ratio" alle geschafften durch alle Versuche,
 * sonst der Durchschnitt.
 */
export function aggregate(ex: ExerciseDef, list: ResultEntry[]): number | null {
  if (ex.result.kind === 'winloss') {
    const m = mean(list.map((r) => r.value))
    return m === null ? null : m * 100
  }
  if (ex.result.kind !== 'ratio') return mean(list.map((r) => r.value))
  const attempts = list.reduce((s, r) => s + (r.attempts ?? 0), 0)
  if (attempts === 0) return null
  return (list.reduce((s, r) => s + r.value, 0) / attempts) * 100
}
