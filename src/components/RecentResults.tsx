import { describeParams, getExercise } from '../data/exercises'
import { db, useExerciseResults } from '../data/store'
import { formatDateTime, formatDuration, formatResult } from '../lib/format'

/** Liste der zuletzt eingetragenen Übungen, mit Löschen. */
export function RecentResults({ limit = 15 }: { limit?: number }) {
  const results = useExerciseResults()

  if (results === null) return <p className="muted">Lädt …</p>
  if (results.length === 0) return <p className="muted">Noch keine Übungen eingetragen.</p>

  const sorted = [...results].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit)

  return (
    <ul className="list">
      {sorted.map((r) => {
        const ex = getExercise(r.exerciseId)
        if (!ex) return null
        const paramText = describeParams(ex, r.params)
        return (
          <li key={r.id} className="list-item">
            <div className="list-main">
              <div className="list-title">
                {ex.name}
                {paramText && <span className="muted"> · {paramText}</span>}
              </div>
              <div className="muted small">
                {formatDateTime(r.createdAt)}
                {r.durationSec !== null && ` · Dauer ${formatDuration(r.durationSec)}`}
                {r.trainingSessionId && ' · im Training'}
              </div>
            </div>
            <div className="list-value">{formatResult(ex, r.value)}</div>
            <button
              type="button"
              className="icon-btn"
              aria-label="Eintrag löschen"
              title="Eintrag löschen"
              onClick={() => {
                if (window.confirm(`${ex.name} vom ${formatDateTime(r.createdAt)} löschen?`)) {
                  void db.exerciseResults.remove(r.id).catch(() => {})
                }
              }}
            >
              ✕
            </button>
          </li>
        )
      })}
    </ul>
  )
}
