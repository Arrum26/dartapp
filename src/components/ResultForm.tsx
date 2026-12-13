import { useState, type FormEvent } from 'react'
import type { ExerciseDef } from '../data/types'
import { formatNumber, parseNumber } from '../lib/format'

interface Props {
  exercise: ExerciseDef
  onSubmit: (value: number) => void
  onCancel: () => void
  cancelLabel?: string
}

function validate(ex: ExerciseDef, input: string): { value: number } | { error: string } {
  const value = parseNumber(input)
  const r = ex.result
  if (value === null) return { error: 'Bitte eine Zahl eingeben.' }
  if (!r.allowDecimals && !Number.isInteger(value)) return { error: 'Bitte eine ganze Zahl eingeben.' }
  if (value < r.min) return { error: `Der Wert darf nicht kleiner als ${formatNumber(r.min)} sein.` }
  if (r.max !== undefined && value > r.max) return { error: `Der Wert darf nicht größer als ${formatNumber(r.max)} sein.` }
  return { value }
}

/** Eingabe des Ergebnisses am Ende einer Übung. */
export function ResultForm({ exercise, onSubmit, onCancel, cancelLabel = 'Abbrechen' }: Props) {
  const [input, setInput] = useState('')
  const [error, setError] = useState<string | null>(null)
  const allowsNegative = exercise.result.min < 0

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const checked = validate(exercise, input)
    if ('error' in checked) {
      setError(checked.error)
      return
    }
    onSubmit(checked.value)
  }

  return (
    <form className="stack" onSubmit={handleSubmit} noValidate>
      <label className="field">
        <span className="field-label">{exercise.result.label}</span>
        <input
          className="input input-big"
          // Für negative Werte (Bob´s 27) braucht das Handy eine Tastatur mit Minus.
          inputMode={allowsNegative ? 'text' : exercise.result.allowDecimals ? 'decimal' : 'numeric'}
          autoFocus
          value={input}
          onChange={(e) => {
            setInput(e.target.value)
            setError(null)
          }}
          aria-invalid={error !== null}
        />
        {exercise.result.kind === 'hits' && <span className="muted small">von 30 Darts</span>}
      </label>
      {error && <p className="error">{error}</p>}
      <div className="row">
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          {cancelLabel}
        </button>
        <button type="submit" className="btn btn-primary">
          Speichern
        </button>
      </div>
    </form>
  )
}
