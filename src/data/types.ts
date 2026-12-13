/** Was am Ende einer Übung eingetragen wird. */
export type ResultKind = 'points' | 'percent' | 'hits'

export interface ParamOption {
  value: string
  label: string
}

/** Eine Auswahl, die man vor der Übung trifft (z. B. Zielfeld oder Anzahl Aufnahmen). */
export interface ParamDef {
  key: string
  label: string
  options: ParamOption[]
  /** Vorausgewählter Wert; ohne Angabe die erste Option. */
  defaultValue?: string
  /** Darstellung im Kurztext: "Zielfeld 20" (Standard), "10 Aufnahmen" oder nur "Doppel". */
  display?: 'labelFirst' | 'valueFirst' | 'valueOnly'
}

export interface ResultDef {
  kind: ResultKind
  /** Beschriftung des Eingabefelds, z. B. "Punktzahl". */
  label: string
  min: number
  max?: number
  /** Kommazahlen erlaubt (z. B. bei Prozent). */
  allowDecimals?: boolean
}

export type ExerciseParams = Record<string, string>

export interface ExerciseDef {
  id: string
  name: string
  params: ParamDef[]
  result: ResultDef
  /** Statistik getrennt nach Auswahl (z. B. D16 und T20 einzeln). */
  splitStats?: boolean
  /** Zusatzinfo, die bei der Übung angezeigt wird. */
  note?: string
  /** Liefert eine Fehlermeldung, wenn die Auswahl nicht zusammenpasst. */
  validate?: (params: ExerciseParams) => string | null
  /** Kurze Beschreibung der Auswahl, z. B. "T20". Ohne Angabe wird sie aus den Optionen gebaut. */
  formatParams?: (params: ExerciseParams) => string
}

/** Ein gespeichertes Übungsergebnis. */
export interface ExerciseResult {
  id: string
  exerciseId: string
  params: ExerciseParams
  value: number
  /** Gemessene Dauer in Sekunden; null, wenn nur das Ergebnis eingetragen wurde. */
  durationSec: number | null
  createdAt: string
  /** Gehört zu einem gestarteten Training (kommt in einem späteren Schritt). */
  trainingSessionId?: string
}

export type NewExerciseResult = Omit<ExerciseResult, 'id' | 'createdAt'>

/** Eine Übung innerhalb eines Trainingsplans. */
export interface TrainingItem {
  id: string
  exerciseId: string
  params: ExerciseParams
  /** Richtzeit in Minuten */
  minutes: number
}

export interface TrainingPlan {
  id: string
  name: string
  items: TrainingItem[]
  createdAt: string
  updatedAt: string
}

/** Ein durchgeführtes Training. Die Ergebnisse hängen über trainingSessionId daran. */
export interface TrainingSession {
  id: string
  planId: string
  planName: string
  startedAt: string
  endedAt: string
  totalSec: number
  completedCount: number
  plannedCount: number
  createdAt: string
}

export interface Opponent {
  id: string
  name: string
  createdAt: string
}

export type GameType = 'liga' | 'turnier' | 'freundschaft'

export interface Game {
  id: string
  /** Datum im Format JJJJ-MM-TT */
  date: string
  opponentId: string
  type: GameType
  /** z. B. "501" */
  mode: string
  /** z. B. "Best of 5 Sets" (optional) */
  format: string
  setsWon: number | null
  setsLost: number | null
  legsWon: number
  legsLost: number
  average: number | null
  first9: number | null
  /** Doppelquote in % */
  checkoutPct: number | null
  /** Bestes Leg in Darts */
  bestLeg: number | null
  highestFinish: number | null
  count180: number
  count171: number
  count140: number
  /** Alle Finishes ab 100 */
  highFinishes: number[]
  notes: string
  createdAt: string
}
