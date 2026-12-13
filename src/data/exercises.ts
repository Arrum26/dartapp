import type { ExerciseDef, ExerciseParams, ParamOption } from './types'

function numberOptions(from: number, to: number): ParamOption[] {
  const options: ParamOption[] = []
  for (let n = from; n <= to; n++) options.push({ value: String(n), label: String(n) })
  return options
}

const segmentOptions: ParamOption[] = [...numberOptions(1, 20), { value: '25', label: 'Bull' }]

export const EXERCISES: ExerciseDef[] = [
  {
    id: 'scoring20',
    name: 'Scoring 20 Aufnahmen',
    splitStats: true,
    params: [{ key: 'target', label: 'Zielfeld', options: numberOptions(15, 20), defaultValue: '20' }],
    result: { kind: 'points', label: 'Punktzahl', min: 0, max: 3600 },
  },
  {
    id: 'highscore',
    name: 'Highscore',
    params: [{ key: 'rounds', label: 'Aufnahmen', options: numberOptions(7, 20), defaultValue: '10', display: 'valueFirst' }],
    result: { kind: 'points', label: 'Punktzahl', min: 0, max: 3600 },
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
    note: 'Immer 10 Aufnahmen (30 Darts).',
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
    ],
    result: { kind: 'hits', label: 'Treffer', min: 0, max: 30 },
    validate: (p) =>
      p.ring === 'triple' && p.segment === '25' ? 'Ein Triple-Bull gibt es nicht. Wähle Doppel für das Bullseye.' : null,
    formatParams: (p) => {
      if (p.segment === '25') return 'Bullseye'
      return `${p.ring === 'triple' ? 'T' : 'D'}${p.segment}`
    },
  },
]

export const SEGMENT_DARTS = 30

export function getExercise(id: string): ExerciseDef | undefined {
  return EXERCISES.find((e) => e.id === id)
}

export function defaultParams(ex: ExerciseDef): ExerciseParams {
  const params: ExerciseParams = {}
  for (const p of ex.params) params[p.key] = p.defaultValue ?? p.options[0].value
  return params
}

/** Kurztext der gewählten Optionen, z. B. "Zielfeld 20" oder "T20". */
export function describeParams(ex: ExerciseDef, params: ExerciseParams): string {
  if (ex.formatParams) return ex.formatParams(params)
  return ex.params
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
export function variantKey(ex: ExerciseDef, params: ExerciseParams): string {
  return ex.splitStats ? ex.params.map((p) => params[p.key] ?? '').join('|') : ''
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
          const first = p.options[0].label
          const last = p.options[p.options.length - 1].label
          return p.options.length > 3 ? `${p.label} ${first}–${last}` : p.options.map((o) => o.label).join('/')
        })
        .join(' · ')
    : 'Keine Auswahl'
  return `${before} → ${ex.result.label}`
}
