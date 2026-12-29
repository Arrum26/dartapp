import { Link, useNavigate } from 'react-router-dom'
import { useToast } from '../../components/Toast'
import { describeParams, getExercise, isKnownItem, isPause } from '../../data/exercises'
import { db, newId, nowIso, useTrainingPlans, useTrainingSessions } from '../../data/store'
import type { TrainingPlan } from '../../data/types'
import { formatDay } from '../../lib/dates'
import { useActiveRun } from '../../run/ActiveRun'

export function TrainingsPage() {
  const plans = useTrainingPlans()
  const sessions = useTrainingSessions()
  const { startTraining } = useActiveRun()
  const navigate = useNavigate()
  const toast = useToast()

  if (plans === null) return <p className="muted">Lädt …</p>

  const lastDone = new Map<string, string>()
  for (const s of sessions ?? []) {
    const prev = lastDone.get(s.planId)
    if (!prev || s.startedAt > prev) lastDone.set(s.planId, s.startedAt)
  }

  const sorted = [...plans].sort((a, b) => a.name.localeCompare(b.name, 'de'))

  async function copy(plan: TrainingPlan) {
    const now = nowIso()
    try {
      await db.trainingPlans.put({
        ...plan,
        id: newId(),
        name: `${plan.name} (Kopie)`,
        items: plan.items.map((i) => ({ ...i, id: newId() })),
        createdAt: now,
        updatedAt: now,
      })
      toast(`„${plan.name}“ kopiert`)
    } catch {
      // Fehler wird angezeigt
    }
  }

  async function remove(plan: TrainingPlan) {
    if (!window.confirm(`Training „${plan.name}“ löschen? Bereits eingetragene Ergebnisse bleiben erhalten.`)) return
    try {
      await db.trainingPlans.remove(plan.id)
      toast(`„${plan.name}“ gelöscht`)
    } catch {
      // Fehler wird angezeigt
    }
  }

  return (
    <div className="stack">
      <div className="row row-start">
        <Link to="neu" className="btn btn-primary">
          + Neues Training
        </Link>
      </div>

      {sorted.length === 0 && (
        <div className="card">
          <p className="muted">
            Noch keine Trainings angelegt. Stell dir ein Training aus mehreren Übungen zusammen und lege fest, wie lange
            du jede Übung machen willst.
          </p>
        </div>
      )}

      {sorted.map((stored) => {
        // Übungen, die es nicht mehr gibt (z. B. Highscore), werden ausgelassen.
        const plan = { ...stored, items: stored.items.filter(isKnownItem) }
        const minutes = plan.items.reduce((s, i) => s + i.minutes, 0)
        const exerciseCount = plan.items.filter((i) => !isPause(i)).length
        const pauseCount = plan.items.length - exerciseCount
        const last = lastDone.get(plan.id)
        return (
          <article key={plan.id} className="card stack-sm">
            <div>
              <h2 className="card-title">{plan.name}</h2>
              <p className="muted small">
                {exerciseCount} {exerciseCount === 1 ? 'Übung' : 'Übungen'}
                {pauseCount > 0 && ` · ${pauseCount} ${pauseCount === 1 ? 'Pause' : 'Pausen'}`} · {minutes} min
                {last && ` · zuletzt am ${formatDay(last)}`}
              </p>
            </div>
            <ol className="plan-items">
              {plan.items.map((it) => {
                if (isPause(it)) {
                  return (
                    <li key={it.id} className="muted">
                      Pause · {it.minutes} min
                    </li>
                  )
                }
                const ex = getExercise(it.exerciseId)
                const p = ex ? describeParams(ex, it.params) : ''
                return (
                  <li key={it.id}>
                    {ex?.name}
                    {p && <span className="muted"> · {p}</span>}
                    <span className="muted"> · {it.minutes} min</span>
                  </li>
                )
              })}
            </ol>
            <div className="row">
              <button type="button" className="btn btn-ghost" onClick={() => void remove(stored)}>
                Löschen
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => void copy(plan)}>
                Kopieren
              </button>
              <button type="button" className="btn" onClick={() => navigate(plan.id)}>
                Bearbeiten
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={exerciseCount === 0}
                onClick={() => startTraining(plan)}
              >
                Starten
              </button>
            </div>
          </article>
        )
      })}
    </div>
  )
}
