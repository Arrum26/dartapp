import { useState } from 'react'
import { ParamPicker } from '../../components/ParamPicker'
import { RecentResults } from '../../components/RecentResults'
import { ResultForm } from '../../components/ResultForm'
import { useToast } from '../../components/Toast'
import { EXERCISES, defaultParams, describeExercise, describeParams } from '../../data/exercises'
import { db, newId, nowIso } from '../../data/store'
import type { ExerciseDef, ExerciseParams, ResultEntry } from '../../data/types'
import { formatResult } from '../../lib/format'
import { useActiveRun } from '../../run/ActiveRun'

type View =
  | { kind: 'list' }
  | { kind: 'setup'; exercise: ExerciseDef; params: ExerciseParams }
  | { kind: 'quick'; exercise: ExerciseDef; params: ExerciseParams }

/**
 * Einzelne Übungen starten oder nur das Ergebnis eintragen,
 * z. B. während des Vereinstrainings.
 */
export function ExercisesPage() {
  const [view, setView] = useState<View>({ kind: 'list' })
  const toast = useToast()
  const { startExercise } = useActiveRun()

  async function saveQuick(exercise: ExerciseDef, params: ExerciseParams, entry: ResultEntry) {
    try {
      await db.exerciseResults.put({
        id: newId(),
        createdAt: nowIso(),
        exerciseId: exercise.id,
        params,
        ...entry,
        durationSec: null,
      })
    } catch {
      return
    }
    toast(`Gespeichert: ${exercise.name}, ${formatResult(exercise, entry, params)}`)
    setView({ kind: 'list' })
  }

  const backToList = () => setView({ kind: 'list' })

  if (view.kind === 'setup') {
    return (
      <SetupView
        exercise={view.exercise}
        params={view.params}
        onChange={(params) => setView({ ...view, params })}
        onBack={backToList}
        onStart={() => {
          startExercise(view.exercise, view.params)
          setView({ kind: 'list' })
        }}
        onQuick={() => setView({ ...view, kind: 'quick' })}
      />
    )
  }

  if (view.kind === 'quick') {
    const p = describeParams(view.exercise, view.params)
    return (
      <section className="card stack">
        <header>
          <p className="muted small">Ergebnis eintragen</p>
          <h2 className="card-title">{view.exercise.name}</h2>
          {p && <p className="muted">{p}</p>}
        </header>
        <ResultForm
          exercise={view.exercise}
          params={view.params}
          cancelLabel="Zurück"
          onCancel={() => setView({ ...view, kind: 'setup' })}
          onSubmit={(entry) => void saveQuick(view.exercise, view.params, entry)}
        />
      </section>
    )
  }

  return (
    <div className="stack-lg">
      <section>
        <h2 className="section-title">Übung auswählen</h2>
        <div className="grid">
          {EXERCISES.map((ex) => (
            <button
              key={ex.id}
              type="button"
              className="card card-button"
              onClick={() => setView({ kind: 'setup', exercise: ex, params: defaultParams(ex) })}
            >
              <span className="card-title">{ex.name}</span>
              <span className="muted small">{describeExercise(ex)}</span>
            </button>
          ))}
        </div>
      </section>
      <section>
        <h2 className="section-title">Zuletzt eingetragen</h2>
        <RecentResults />
      </section>
    </div>
  )
}

interface SetupProps {
  exercise: ExerciseDef
  params: ExerciseParams
  onChange: (p: ExerciseParams) => void
  onBack: () => void
  onStart: () => void
  onQuick: () => void
}

function SetupView({ exercise, params, onChange, onBack, onStart, onQuick }: SetupProps) {
  const error = exercise.validate?.(params) ?? null
  return (
    <section className="card stack">
      <header>
        <button type="button" className="link-btn" onClick={onBack}>
          ← Alle Übungen
        </button>
        <h2 className="card-title">{exercise.name}</h2>
        {exercise.note && <p className="muted small">{exercise.note}</p>}
      </header>
      <ParamPicker exercise={exercise} value={params} onChange={onChange} />
      {error && <p className="error">{error}</p>}
      <div className="row">
        <button type="button" className="btn" onClick={onQuick} disabled={error !== null}>
          Nur Ergebnis eintragen
        </button>
        <button type="button" className="btn btn-primary" onClick={onStart} disabled={error !== null}>
          Mit Stoppuhr starten
        </button>
      </div>
    </section>
  )
}
