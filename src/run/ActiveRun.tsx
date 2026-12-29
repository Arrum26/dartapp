import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { ExerciseRunner } from '../components/ExerciseRunner'
import { useToast } from '../components/Toast'
import { describeParams, getExercise, isGame, isPause, isSpecialItem, normalizeParams } from '../data/exercises'
import { db, newId, nowIso, useGames, useOpponents } from '../data/store'
import { GameForm } from '../pages/games/GameForm'
import { lastMode } from '../lib/games'
import type { ExerciseDef, ExerciseParams, ExerciseResult, ResultEntry, TrainingItem, TrainingPlan } from '../data/types'
import { formatDuration, formatResult } from '../lib/format'
import { playAlarm, unlockAudio } from '../lib/sound'
import { useStopwatch } from '../hooks/useStopwatch'
import { useWakeLock } from '../hooks/useWakeLock'

/** Anzahl der echten Übungen (ohne Pausen und Spiele) */
const countExercises = (items: TrainingItem[]) => items.filter((i) => !isSpecialItem(i)).length
const countGames = (items: TrainingItem[]) => items.filter(isGame).length

type Run =
  | { kind: 'exercise'; exercise: ExerciseDef; params: ExerciseParams }
  | {
      kind: 'training'
      plan: TrainingPlan
      sessionId: string
      startedAt: string
      index: number
      results: ExerciseResult[]
      /** Zahl der im Training eingetragenen Spiele */
      games: number
      finished: { totalSec: number } | null
    }

interface ActiveRunApi {
  startExercise: (exercise: ExerciseDef, params: ExerciseParams) => void
  startTraining: (plan: TrainingPlan) => void
}

const ActiveRunContext = createContext<ActiveRunApi>({ startExercise: () => {}, startTraining: () => {} })

// eslint-disable-next-line react/only-export-components
export function useActiveRun() {
  return useContext(ActiveRunContext)
}

/**
 * Hält eine laufende Übung oder ein laufendes Training. Wird über der ganzen App
 * angezeigt, damit ein Tab-Wechsel nichts kaputt macht.
 */
export function ActiveRunProvider({ children }: { children: ReactNode }) {
  const [run, setRun] = useState<Run | null>(null)
  const toast = useToast()
  const busy = run !== null && !(run.kind === 'training' && run.finished)

  // Warnung beim Schließen oder Neuladen der Seite während einer Übung
  useEffect(() => {
    if (!busy) return
    const handler = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [busy])

  useEffect(() => {
    document.body.classList.toggle('run-open', run !== null)
    window.scrollTo({ top: 0 })
  }, [run])

  const api: ActiveRunApi = {
    startExercise(exercise, params) {
      unlockAudio()
      setRun({ kind: 'exercise', exercise, params })
    },
    startTraining(plan) {
      unlockAudio()
      setRun({
        kind: 'training',
        plan,
        sessionId: newId(),
        startedAt: nowIso(),
        index: 0,
        results: [],
        games: 0,
        finished: null,
      })
    },
  }

  async function saveExercise(r: Extract<Run, { kind: 'exercise' }>, entry: ResultEntry, durationSec: number) {
    try {
      await db.exerciseResults.put({
        id: newId(),
        createdAt: nowIso(),
        exerciseId: r.exercise.id,
        params: r.params,
        ...entry,
        durationSec,
      })
    } catch {
      return // Fehlermeldung kommt aus der Datenschicht, Eingabe bleibt offen
    }
    toast(`Gespeichert: ${r.exercise.name}, ${formatResult(r.exercise, entry, r.params)}`)
    setRun(null)
  }

  async function finishTraining(r: Extract<Run, { kind: 'training' }>, results: ExerciseResult[]) {
    const totalSec = Math.round((Date.now() - new Date(r.startedAt).getTime()) / 1000)
    if (results.length > 0 || r.games > 0) {
      try {
        await db.trainingSessions.put({
          id: r.sessionId,
          planId: r.plan.id,
          planName: r.plan.name,
          startedAt: r.startedAt,
          endedAt: nowIso(),
          totalSec,
          completedCount: results.length,
          plannedCount: countExercises(r.plan.items),
          gameCount: r.games,
          createdAt: nowIso(),
        })
      } catch {
        // Fehler wird angezeigt; die Zusammenfassung trotzdem zeigen, die Ergebnisse sind gespeichert.
      }
    }
    setRun({ ...r, results, finished: { totalSec } })
  }

  async function saveTrainingStep(r: Extract<Run, { kind: 'training' }>, entry: ResultEntry, durationSec: number) {
    const item = r.plan.items[r.index]
    const result: ExerciseResult = {
      id: newId(),
      createdAt: nowIso(),
      exerciseId: item.exerciseId,
      params: item.params,
      ...entry,
      durationSec,
      trainingSessionId: r.sessionId,
    }
    try {
      await db.exerciseResults.put(result)
    } catch {
      return
    }
    const results = [...r.results, result]
    if (r.index + 1 >= r.plan.items.length) await finishTraining(r, results)
    else setRun({ ...r, index: r.index + 1, results })
  }

  function gameSaved(r: Extract<Run, { kind: 'training' }>) {
    skipStep({ ...r, games: r.games + 1 })
  }

  function skipStep(r: Extract<Run, { kind: 'training' }>) {
    if (r.index + 1 >= r.plan.items.length) void finishTraining(r, r.results)
    else setRun({ ...r, index: r.index + 1 })
  }

  return (
    <ActiveRunContext.Provider value={api}>
      {children}
      {run && (
        <div className="run-overlay" role="dialog" aria-modal="true" aria-label="Laufende Übung">
          <div className="run-inner">
            {run.kind === 'exercise' && (
              <ExerciseRunner
                exercise={run.exercise}
                params={run.params}
                targetSec={run.exercise.targetSecFromParams?.(normalizeParams(run.exercise, run.params)) ?? undefined}
                onCancel={() => setRun(null)}
                onDone={(entry, sec) => void saveExercise(run, entry, sec)}
              />
            )}
            {run.kind === 'training' && !run.finished && (
              <TrainingStep
                run={run}
                onDone={(entry, sec) => void saveTrainingStep(run, entry, sec)}
                onSkip={() => skipStep(run)}
                onGameSaved={() => gameSaved(run)}
                onStop={() => {
                  const anything = run.results.length > 0 || run.games > 0
                  const msg = anything
                    ? 'Training jetzt beenden? Alles bisher Eingetragene bleibt gespeichert.'
                    : 'Training abbrechen? Es wurde noch nichts eingetragen.'
                  if (!window.confirm(msg)) return
                  if (anything) void finishTraining(run, run.results)
                  else setRun(null)
                }}
              />
            )}
            {run.kind === 'training' && run.finished && (
              <TrainingSummary run={run} totalSec={run.finished.totalSec} onClose={() => setRun(null)} />
            )}
          </div>
        </div>
      )}
    </ActiveRunContext.Provider>
  )
}

function useClock(startIso: string): number {
  const start = new Date(startIso).getTime()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])
  return Math.max(0, Math.floor((now - start) / 1000))
}

function TrainingStep({
  run,
  onDone,
  onSkip,
  onGameSaved,
  onStop,
}: {
  run: Extract<Run, { kind: 'training' }>
  onDone: (entry: ResultEntry, sec: number) => void
  onSkip: () => void
  onGameSaved: () => void
  onStop: () => void
}) {
  const total = useClock(run.startedAt)
  const item = run.plan.items[run.index]
  const exercise = getExercise(item.exerciseId)
  const next = run.plan.items[run.index + 1]
  const nextEx = next && !isSpecialItem(next) ? getExercise(next.exerciseId) : undefined
  const exerciseNo = countExercises(run.plan.items.slice(0, run.index + 1))
  const exerciseTotal = countExercises(run.plan.items)

  return (
    <div className="stack">
      <div className="run-head">
        <div>
          <div className="run-title">{run.plan.name}</div>
          <div className="muted small">Gesamtzeit {formatDuration(total)}</div>
        </div>
        <button type="button" className="btn btn-ghost" onClick={onStop}>
          Training beenden
        </button>
      </div>
      <div className="progress" aria-hidden="true">
        {run.plan.items.map((it, i) => (
          <span key={it.id} className={i < run.index ? 'done' : i === run.index ? 'current' : ''} />
        ))}
      </div>
      {isPause(item) ? (
        <PauseStep key={run.index} minutes={item.minutes} onDone={onSkip} isLast={!next} />
      ) : isGame(item) ? (
        <GameStep
          key={run.index}
          sessionId={run.sessionId}
          caption={`Spiel${countGames(run.plan.items) > 1 ? ` ${countGames(run.plan.items.slice(0, run.index + 1))} von ${countGames(run.plan.items)}` : ''} · Richtzeit ${item.minutes} min`}
          onSaved={onGameSaved}
          onSkip={onSkip}
        />
      ) : exercise ? (
        <ExerciseRunner
          key={run.index}
          exercise={exercise}
          params={item.params}
          targetSec={item.minutes * 60}
          caption={`Übung ${exerciseNo} von ${exerciseTotal} · Richtzeit ${item.minutes} min`}
          cancelLabel="Überspringen"
          cancelConfirm="Diese Übung überspringen? Es wird nichts eingetragen."
          onCancel={onSkip}
          onDone={onDone}
        />
      ) : (
        <div className="card stack">
          <p>Diese Übung gibt es nicht mehr.</p>
          <button type="button" className="btn" onClick={onSkip}>
            Weiter
          </button>
        </div>
      )}
      {next && isSpecialItem(next) && (
        <p className="muted small">
          Danach: {isPause(next) ? 'Pause' : 'Spiel'} ({next.minutes} min)
        </p>
      )}
      {nextEx && (
        <p className="muted small">
          Danach: {nextEx.name}
          {describeParams(nextEx, next.params) && ` · ${describeParams(nextEx, next.params)}`} ({next.minutes} min)
        </p>
      )}
    </div>
  )
}

/** Spiel im Training: dasselbe Formular wie unter Spiele, gespeichert wird auch dort. */
function GameStep({
  sessionId,
  caption,
  onSaved,
  onSkip,
}: {
  sessionId: string
  caption: string
  onSaved: () => void
  onSkip: () => void
}) {
  const games = useGames()
  const opponents = useOpponents()
  if (games === null || opponents === null) return <p className="muted">Lädt …</p>
  return (
    <div className="stack">
      <p className="muted small">{caption}</p>
      <GameForm
        opponents={opponents}
        defaultMode={lastMode(games)}
        embedded={{ trainingSessionId: sessionId, onSaved, onSkip }}
      />
    </div>
  )
}

/** Pause im Training: Countdown, Signal bei 0, danach weiter mit dem nächsten Schritt. */
function PauseStep({ minutes, onDone, isLast }: { minutes: number; onDone: () => void; isLast: boolean }) {
  const { elapsedSec, running, pause, resume } = useStopwatch(true)
  const total = minutes * 60
  const remaining = total - elapsedSec
  const over = remaining <= 0
  const alarmed = useRef(false)
  useWakeLock(true)

  useEffect(() => {
    if (over && !alarmed.current) {
      alarmed.current = true
      playAlarm()
    }
  }, [over])

  return (
    <section className="card stack">
      <header>
        <p className="muted small">Pause · {minutes} min</p>
        <h2 className="card-title">Pause</h2>
      </header>
      <div className={`timer${over ? ' timer-over' : ''}${running ? '' : ' timer-paused'}`}>
        <div className="timer-value">{over ? `+${formatDuration(-remaining)}` : formatDuration(remaining)}</div>
        <div className="timer-sub">{over ? 'Pause vorbei' : running ? 'verbleibend' : 'Angehalten'}</div>
      </div>
      <div className="row">
        <button type="button" className="btn btn-primary" onClick={onDone}>
          {isLast ? 'Training abschließen' : 'Weiter'}
        </button>
        {!over && (
          <button type="button" className="btn" onClick={running ? pause : resume}>
            {running ? 'Anhalten' : 'Fortsetzen'}
          </button>
        )}
      </div>
    </section>
  )
}

function TrainingSummary({
  run,
  totalSec,
  onClose,
}: {
  run: Extract<Run, { kind: 'training' }>
  totalSec: number
  onClose: () => void
}) {
  return (
    <section className="card stack">
      <header>
        <p className="muted small">Training abgeschlossen</p>
        <h2 className="card-title">{run.plan.name}</h2>
      </header>
      <div className="tiles">
        <div className="tile">
          <div className="tile-label">Gesamtzeit</div>
          <div className="tile-value">{formatDuration(totalSec)}</div>
        </div>
        {countExercises(run.plan.items) > 0 && (
          <div className="tile">
            <div className="tile-label">Übungen</div>
            <div className="tile-value">
              {run.results.length} von {countExercises(run.plan.items)}
            </div>
          </div>
        )}
        {countGames(run.plan.items) > 0 && (
          <div className="tile">
            <div className="tile-label">Spiele eingetragen</div>
            <div className="tile-value">
              {run.games} von {countGames(run.plan.items)}
            </div>
          </div>
        )}
      </div>
      {run.results.length > 0 && (
        <ul className="list">
          {run.results.map((r) => {
            const ex = getExercise(r.exerciseId)
            if (!ex) return null
            const p = describeParams(ex, r.params)
            return (
              <li key={r.id} className="list-item">
                <div className="list-main">
                  <div className="list-title">
                    {ex.name}
                    {p && <span className="muted"> · {p}</span>}
                  </div>
                  {r.durationSec !== null && <div className="muted small">Dauer {formatDuration(r.durationSec)}</div>}
                </div>
                <div className="list-value">{formatResult(ex, r)}</div>
              </li>
            )
          })}
        </ul>
      )}
      <div className="row">
        <button type="button" className="btn btn-primary" onClick={onClose}>
          Fertig
        </button>
      </div>
    </section>
  )
}
