/** Was am Ende einer Übung eingetragen wird. ratio = "geschafft von versucht", z. B. 7 von 12 Checkouts */
export type ResultKind = 'points' | 'percent' | 'hits' | 'ratio' | 'number' | 'winloss'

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
  /** Text für die Übersicht, z. B. "Aufnahmen oder Zeit" (sonst aus den Optionen gebaut) */
  summary?: string
  /** Auswahl nur anzeigen, wenn diese Bedingung erfüllt ist (z. B. Bot-Stärke nur bei Bot) */
  showIf?: (params: ExerciseParams) => boolean
}

export interface ResultDef {
  kind: ResultKind
  /** Beschriftung des Eingabefelds, z. B. "Punktzahl". */
  label: string
  min: number
  max?: number
  /** Kommazahlen erlaubt (z. B. bei Prozent). */
  allowDecimals?: boolean
  /**
   * Nur bei "ratio": steht die Zahl der Versuche durch die Auswahl schon fest
   * (z. B. 20 Aufnahmen), wird nur "geschafft" abgefragt.
   */
  fixedAttempts?: (params: ExerciseParams) => number | null
  /** Höchstwert abhängig von der Auswahl (z. B. Treffer höchstens 3 je Aufnahme); null = keine Grenze */
  maxFromParams?: (params: ExerciseParams) => number | null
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
  /** Werte für Auswahlfelder, die ältere Einträge noch nicht hatten */
  legacyParams?: ExerciseParams
  /** Zeitvorgabe aus der Auswahl (in Sekunden): Nach Ablauf kommt das Signal. */
  targetSecFromParams?: (params: ExerciseParams) => number | null
}

/** Das am Ende einer Übung eingetragene Ergebnis */
export interface ResultEntry {
  /** Punkte, Prozent, Treffer bzw. bei "ratio" die Zahl der geschafften */
  value: number
  /** nur bei "ratio": Zahl der Versuche */
  attempts?: number
}

/** Ein gespeichertes Übungsergebnis. */
export interface ExerciseResult {
  id: string
  exerciseId: string
  params: ExerciseParams
  value: number
  /** nur bei Übungen mit "geschafft von versucht" */
  attempts?: number
  /** Gemessene Dauer in Sekunden; null, wenn nur das Ergebnis eingetragen wurde. */
  durationSec: number | null
  createdAt: string
  /** Gehört zu einem gestarteten Training */
  trainingSessionId?: string
}

export type NewExerciseResult = Omit<ExerciseResult, 'id' | 'createdAt'>

/** Eine Übung innerhalb eines Trainingsplans – oder eine Pause (exerciseId "pause"). */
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
  /** Im Training eingetragene Spiele */
  gameCount?: number
  createdAt: string
}

export interface Opponent {
  id: string
  name: string
  createdAt: string
}

export type GameType = 'liga' | 'turnier' | 'freundschaft' | 'training'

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
  /** Im Rahmen eines Trainings eingetragen */
  trainingSessionId?: string
}

/** Art eines Eintrags in der Jahresübersicht */
export type YearEntryKind = 'score180' | 'score162' | 'highFinish' | 'shortLeg'

/** Ein Eintrag in der Jahresübersicht: Highscore, Highfinish oder Shortleg */
export interface YearEntry {
  id: string
  kind: YearEntryKind
  /** Datum im Format JJJJ-MM-TT */
  date: string
  /** Highscores: Anzahl; Highfinish: das Finish; Shortleg: benötigte Darts */
  value: number
  createdAt: string
}
