import { useState, type FormEvent } from 'react'
import { normalizeParams, resultMax, segmentDarts } from '../data/exercises'
import type { ExerciseDef, ExerciseParams, ResultEntry } from '../data/types'
import { formatNumber, parseNumber } from '../lib/format'

interface Props {
  exercise: ExerciseDef
  params: ExerciseParams
  onSubmit: (entry: ResultEntry) => void
  onCancel: () => void
  cancelLabel?: string
}

function checkValue(ex: ExerciseDef, input: string, max: number | undefined): { value: number } | { error: string } {
  const value = parseNumber(input)
  const r = ex.result
  if (value === null) return { error: 'Bitte eine Zahl eingeben.' }
  if (!r.allowDecimals && !Number.isInteger(value)) return { error: 'Bitte eine ganze Zahl eingeben.' }
  if (value < r.min) return { error: `Der Wert darf nicht kleiner als ${formatNumber(r.min)} sein.` }
  if (max !== undefined && value > max) return { error: `Der Wert darf nicht größer als ${formatNumber(max)} sein.` }
  return { value }
}

/** Eingabe des Ergebnisses am Ende einer Übung. */
export function ResultForm({ exercise, params, onSubmit, onCancel, cancelLabel = 'Abbrechen' }: Props) {
  const [input, setInput] = useState('')
  const [attemptsInput, setAttemptsInput] = useState('')
  const [error, setError] = useState<string | null>(null)
  const allowsNegative = exercise.result.min < 0
  const isRatio = exercise.result.kind === 'ratio'
  const darts = segmentDarts(exercise, params)
  const fixedAttempts = isRatio ? (exercise.result.fixedAttempts?.(normalizeParams(exercise, params)) ?? null) : null

  if (exercise.result.kind === 'winloss') {
    return (
      <div className="stack">
        <p className="field-label">Ergebnis</p>
        <div className="winloss">
          <button type="button" className="btn btn-primary btn-big" onClick={() => onSubmit({ value: 1 })}>
            Gewonnen
          </button>
          <button type="button" className="btn btn-danger btn-big" onClick={() => onSubmit({ value: 0 })}>
            Verloren
          </button>
        </div>
        <div className="row">
          <button type="button" className="btn btn-ghost" onClick={onCancel}>
            {cancelLabel}
          </button>
        </div>
      </div>
    )
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const checked = checkValue(exercise, input, resultMax(exercise, params))
    if ('error' in checked) {
      setError(checked.error)
      return
    }
    if (!isRatio) {
      onSubmit({ value: checked.value })
      return
    }
    let attempts = fixedAttempts
    if (attempts === null) {
      const a = parseNumber(attemptsInput)
      if (a === null || !Number.isInteger(a) || a < 1 || a > 999) {
        setError('Bitte bei „Versucht“ eine ganze Zahl ab 1 eingeben.')
        return
      }
      attempts = a
    }
    if (checked.value > attempts) {
      setError(`Du kannst nicht mehr schaffen als versuchen (${attempts}).`)
      return
    }
    onSubmit({ value: checked.value, attempts })
  }

  const clearError = () => setError(null)

  return (
    <form className="stack" onSubmit={handleSubmit} noValidate>
      <div className={isRatio && fixedAttempts === null ? 'result-pair' : undefined}>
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
              clearError()
            }}
            aria-invalid={error !== null}
          />
          {darts !== null && <span className="muted small">von {darts} Darts</span>}
          {fixedAttempts !== null && <span className="muted small">von {fixedAttempts} Versuchen</span>}
        </label>
        {isRatio && fixedAttempts === null && (
          <label className="field">
            <span className="field-label">Versucht</span>
            <input
              className="input input-big"
              inputMode="numeric"
              value={attemptsInput}
              onChange={(e) => {
                setAttemptsInput(e.target.value)
                clearError()
              }}
              aria-invalid={error !== null}
            />
          </label>
        )}
      </div>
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
