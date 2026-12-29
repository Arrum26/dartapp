import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ParamPicker } from '../../components/ParamPicker'
import { useToast } from '../../components/Toast'
import {
  EXERCISES,
  GAME_ID,
  PAUSE_ID,
  defaultParams,
  describeSteps,
  getExercise,
  isGame,
  isPause,
  isSpecialItem,
  usableItems,
} from '../../data/exercises'
import { db, newId, nowIso, useTrainingPlans } from '../../data/store'
import type { TrainingItem, TrainingPlan } from '../../data/types'

/** Neues Training anlegen oder ein vorhandenes bearbeiten. */
export function TrainingEditor() {
  const { planId } = useParams()
  const plans = useTrainingPlans()

  if (plans === null) return <p className="muted">Lädt …</p>
  const existing = planId ? plans.find((p) => p.id === planId) : undefined
  if (planId && !existing) return <p className="muted">Dieses Training gibt es nicht mehr.</p>
  return <EditorForm key={planId ?? 'neu'} existing={existing} />
}

interface Draft {
  name: string
  items: (Omit<TrainingItem, 'minutes'> & { minutes: string })[]
}

function EditorForm({ existing }: { existing?: TrainingPlan }) {
  const navigate = useNavigate()
  const toast = useToast()
  const [draft, setDraft] = useState<Draft>(() => ({
    name: existing?.name ?? '',
    // Übungen, die es nicht mehr gibt (z. B. Highscore), fallen beim Bearbeiten weg.
    items: usableItems(existing?.items ?? []).map((i) => ({ ...i, minutes: String(i.minutes) })),
  }))
  const [errors, setErrors] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  const updateItem = (index: number, patch: Partial<Draft['items'][number]>) =>
    setDraft((d) => ({ ...d, items: d.items.map((it, i) => (i === index ? { ...it, ...patch } : it)) }))

  const move = (index: number, delta: number) =>
    setDraft((d) => {
      const items = [...d.items]
      const target = index + delta
      if (target < 0 || target >= items.length) return d
      ;[items[index], items[target]] = [items[target], items[index]]
      return { ...d, items }
    })

  const removeItem = (index: number) => setDraft((d) => ({ ...d, items: d.items.filter((_, i) => i !== index) }))

  const addPause = () =>
    setDraft((d) => ({ ...d, items: [...d.items, { id: newId(), exerciseId: PAUSE_ID, params: {}, minutes: '5' }] }))

  const addGame = () =>
    setDraft((d) => ({ ...d, items: [...d.items, { id: newId(), exerciseId: GAME_ID, params: {}, minutes: '20' }] }))

  const addItem = (exerciseId: string) => {
    const ex = getExercise(exerciseId)!
    setDraft((d) => ({
      ...d,
      items: [
        ...d.items,
        {
          id: newId(),
          exerciseId,
          params: defaultParams(ex),
          minutes: String((ex.targetSecFromParams?.(defaultParams(ex)) ?? 600) / 60),
        },
      ],
    }))
  }

  function validate(): { plan: TrainingPlan } | { errors: string[] } {
    const errs: string[] = []
    const name = draft.name.trim()
    if (!name) errs.push('Gib dem Training einen Namen.')
    if (!draft.items.some((i) => !isPause(i))) errs.push('Füge mindestens eine Übung oder ein Spiel hinzu.')
    const items: TrainingItem[] = []
    draft.items.forEach((it, i) => {
      const ex = getExercise(it.exerciseId)
      const minutes = Number(it.minutes.replace(',', '.'))
      if (!Number.isInteger(minutes) || minutes < 1 || minutes > 180) {
        errs.push(`Schritt ${i + 1}: Die Zeit muss eine ganze Zahl zwischen 1 und 180 Minuten sein.`)
      }
      const paramError = ex?.validate?.(it.params)
      if (paramError) errs.push(`Schritt ${i + 1}: ${paramError}`)
      items.push({ ...it, minutes })
    })
    if (errs.length) return { errors: errs }
    const now = nowIso()
    return {
      plan: {
        id: existing?.id ?? newId(),
        name,
        items,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      },
    }
  }

  async function save() {
    const checked = validate()
    if ('errors' in checked) {
      setErrors(checked.errors)
      return
    }
    setSaving(true)
    try {
      await db.trainingPlans.put(checked.plan)
      toast(`Training „${checked.plan.name}“ gespeichert`)
      navigate('/training/trainings')
    } catch {
      setSaving(false)
    }
  }

  const totalMinutes = draft.items.reduce((s, i) => s + (Number(i.minutes) || 0), 0)

  return (
    <div className="stack">
      <button type="button" className="link-btn" onClick={() => navigate('/training/trainings')}>
        ← Alle Trainings
      </button>
      <section className="card stack">
        <h2 className="card-title">{existing ? 'Training bearbeiten' : 'Neues Training'}</h2>
        <label className="field">
          <span className="field-label">Name</span>
          <input
            className="input"
            value={draft.name}
            maxLength={80}
            placeholder="z. B. Doppel-Training"
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          />
        </label>
      </section>

      {draft.items.map((it, i) => {
        const pause = isPause(it)
        const game = isGame(it)
        const ex = isSpecialItem(it) ? undefined : getExercise(it.exerciseId)
        if (!pause && !game && !ex) return null
        const kindName = pause ? 'Pause' : game ? 'Spiel' : 'Übung'
        return (
          <section key={it.id} className={`card stack${pause ? ' pause-item' : ''}${game ? ' game-item' : ''}`}>
            <div className="item-head">
              <h3 className="card-title">
                {i + 1}. {pause ? 'Pause' : game ? 'Spiel' : ex!.name}
              </h3>
              <div className="item-actions">
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Nach oben"
                  title="Nach oben"
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Nach unten"
                  title="Nach unten"
                  disabled={i === draft.items.length - 1}
                  onClick={() => move(i, 1)}
                >
                  ↓
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`${kindName} entfernen`}
                  title={`${kindName} entfernen`}
                  onClick={() => removeItem(i)}
                >
                  ✕
                </button>
              </div>
            </div>
            {ex && ex.params.length > 0 && (
              <ParamPicker
                exercise={ex}
                value={it.params}
                onChange={(params) => {
                  // Ist als Umfang eine Zeit gewählt, wird sie zur Richtzeit.
                  const sec = ex.targetSecFromParams?.(params) ?? null
                  updateItem(i, sec !== null ? { params, minutes: String(sec / 60) } : { params })
                }}
              />
            )}
            {ex?.validate?.(it.params) && <p className="error">{ex.validate(it.params)}</p>}
            {game && (
              <p className="muted small">
                Im Training trägst du das Spiel wie unter Spiele ein. Es wird dort gespeichert und zählt in die Spiel-Statistik.
              </p>
            )}
            <label className="field field-inline">
              <span className="field-label">{pause ? 'Dauer (Minuten)' : 'Richtzeit (Minuten)'}</span>
              <input
                className="input input-short"
                inputMode="numeric"
                value={it.minutes}
                onChange={(e) => updateItem(i, { minutes: e.target.value })}
              />
            </label>
          </section>
        )
      })}

      <section className="card stack">
        <h3 className="field-label">Übung, Spiel oder Pause hinzufügen</h3>
        <div className="chips">
          <button type="button" className="chip chip-pause" onClick={addGame}>
            + Spiel
          </button>
          <button type="button" className="chip chip-pause" onClick={addPause}>
            + Pause
          </button>
          {EXERCISES.map((ex) => (
            <button key={ex.id} type="button" className="chip" onClick={() => addItem(ex.id)}>
              + {ex.name}
            </button>
          ))}
        </div>
        <p className="muted small">Eine Übung darf auch mehrmals vorkommen.</p>
      </section>

      {errors.length > 0 && (
        <ul className="error-list" role="alert">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}

      <div className="row sticky-actions">
        <span className="muted small grow">
          {describeSteps(draft.items)} · {totalMinutes} min
        </span>
        <button type="button" className="btn btn-ghost" onClick={() => navigate('/training/trainings')}>
          Abbrechen
        </button>
        <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void save()}>
          Speichern
        </button>
      </div>
    </div>
  )
}
