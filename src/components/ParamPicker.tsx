import { paramVisible } from '../data/exercises'
import type { ExerciseDef, ExerciseParams } from '../data/types'

interface Props {
  exercise: ExerciseDef
  value: ExerciseParams
  onChange: (params: ExerciseParams) => void
}

/** Auswahl vor der Übung als antippbare Felder. */
export function ParamPicker({ exercise, value, onChange }: Props) {
  if (exercise.params.length === 0) {
    return <p className="muted">Bei dieser Übung gibt es vorher nichts auszuwählen.</p>
  }
  return (
    <div className="stack">
      {exercise.params.filter((p) => paramVisible(p, value)).map((p) => (
        <fieldset key={p.key} className="field">
          <legend className="field-label">{p.label}</legend>
          <div className="chips">
            {p.options.map((o) => (
              <button
                key={o.value}
                type="button"
                className={`chip${value[p.key] === o.value ? ' selected' : ''}`}
                aria-pressed={value[p.key] === o.value}
                onClick={() => onChange({ ...value, [p.key]: o.value })}
              >
                {o.label}
              </button>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  )
}
