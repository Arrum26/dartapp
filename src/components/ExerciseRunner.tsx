import { useEffect, useRef, useState } from 'react'
import { describeParams } from '../data/exercises'
import type { ExerciseDef, ExerciseParams, ResultEntry } from '../data/types'
import { useStopwatch } from '../hooks/useStopwatch'
import { useWakeLock } from '../hooks/useWakeLock'
import { formatDuration } from '../lib/format'
import { playAlarm } from '../lib/sound'
import { ResultForm } from './ResultForm'

interface Props {
  exercise: ExerciseDef
  params: ExerciseParams
  /** Richtzeit in Sekunden. Nach Ablauf kommt ein Signal, die Uhr läuft aber weiter. */
  targetSec?: number
  /** Zusatzzeile über dem Titel, z. B. "Übung 2 von 5". */
  caption?: string
  onDone: (entry: ResultEntry, durationSec: number) => void
  onCancel: () => void
  cancelLabel?: string
  cancelConfirm?: string
}

/** Läuft während einer Übung: Stoppuhr, Pause, Beenden, dann Ergebnis eintragen. */
export function ExerciseRunner({
  exercise,
  params,
  targetSec,
  caption,
  onDone,
  onCancel,
  cancelLabel = 'Abbrechen',
  cancelConfirm = 'Übung abbrechen? Es wird nichts gespeichert.',
}: Props) {
  const { elapsedSec, running, pause, resume } = useStopwatch(true)
  const [phase, setPhase] = useState<'running' | 'result'>('running')
  const alarmed = useRef(false)
  useWakeLock(phase === 'running')

  const overtime = targetSec !== undefined && elapsedSec >= targetSec

  useEffect(() => {
    if (overtime && !alarmed.current) {
      alarmed.current = true
      playAlarm()
    }
  }, [overtime])

  function finish() {
    pause()
    setPhase('result')
  }

  function cancel() {
    if (window.confirm(cancelConfirm)) onCancel()
  }

  const paramText = describeParams(exercise, params)

  return (
    <section className="card stack">
      <header>
        {caption && <p className="muted small">{caption}</p>}
        <h2 className="card-title">{exercise.name}</h2>
        {paramText && <p className="muted">{paramText}</p>}
        {exercise.note && <p className="muted small">{exercise.note}</p>}
      </header>

      <div className={`timer${overtime ? ' timer-over' : ''}${running ? '' : ' timer-paused'}`}>
        <div className="timer-value">{formatDuration(elapsedSec)}</div>
        {targetSec !== undefined && (
          <div className="timer-sub">
            {overtime
              ? `Richtzeit erreicht (+${formatDuration(elapsedSec - targetSec)})`
              : `Noch ${formatDuration(targetSec - elapsedSec)} bis zur Richtzeit`}
          </div>
        )}
        {!running && phase === 'running' && <div className="timer-sub">Pausiert</div>}
      </div>

      {phase === 'running' ? (
        <div className="row">
          <button type="button" className="btn btn-ghost" onClick={cancel}>
            {cancelLabel}
          </button>
          <button type="button" className="btn" onClick={running ? pause : resume}>
            {running ? 'Pause' : 'Weiter'}
          </button>
          <button type="button" className="btn btn-primary" onClick={finish}>
            Übung beenden
          </button>
        </div>
      ) : (
        <ResultForm
          exercise={exercise}
          params={params}
          cancelLabel="Zurück zur Uhr"
          onCancel={() => {
            setPhase('running')
            resume()
          }}
          onSubmit={(entry) => onDone(entry, elapsedSec)}
        />
      )}
    </section>
  )
}
