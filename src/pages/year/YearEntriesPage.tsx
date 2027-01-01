import { useState, type KeyboardEvent, type ReactNode } from 'react'
import { useToast } from '../../components/Toast'
import { db, newId, nowIso, useYearEntries } from '../../data/store'
import type { YearEntryKind } from '../../data/types'
import { formatDay, toDateKey } from '../../lib/dates'
import { finishError } from '../../lib/finishes'
import { parseNumber } from '../../lib/format'
import { SHORTLEG_MAX_DARTS, describeYearEntry } from '../../lib/year'

type FieldKey = 'date' | 'count' | 'finish' | 'darts'

/** Eintragen von Highscores, Highfinishes und Shortlegs für die Jahresübersicht */
export function YearEntriesPage() {
  const entries = useYearEntries()
  const toast = useToast()
  const [date, setDate] = useState(() => toDateKey(new Date()))
  const [count, setCount] = useState('1')
  const [finish, setFinish] = useState('')
  const [darts, setDarts] = useState('')
  const [errors, setErrors] = useState<Partial<Record<FieldKey, string>>>({})
  const [saving, setSaving] = useState(false)

  const clear = (key: FieldKey) =>
    setErrors((e) => {
      if (!e[key]) return e
      const rest = { ...e }
      delete rest[key]
      return rest
    })

  async function add(kind: YearEntryKind, value: number, field: FieldKey, after: () => void) {
    if (!date) {
      setErrors((e) => ({ ...e, date: 'Bitte ein Datum wählen.' }))
      return
    }
    setSaving(true)
    try {
      const entry = { id: newId(), kind, date, value, createdAt: nowIso() }
      await db.yearEntries.put(entry)
      toast(`Eingetragen: ${describeYearEntry(entry)} am ${formatDay(date)}`)
      clear(field)
      after()
    } catch {
      // Fehlermeldung kommt aus der Datenschicht
    } finally {
      setSaving(false)
    }
  }

  function addScore(kind: 'score180' | 'score162') {
    const n = parseNumber(count)
    if (n === null || !Number.isInteger(n) || n < 1 || n > 99) {
      setErrors((e) => ({ ...e, count: 'Bitte eine ganze Zahl von 1 bis 99 eingeben.' }))
      return
    }
    void add(kind, n, 'count', () => setCount('1'))
  }

  function addFinish() {
    const n = parseNumber(finish)
    const err = n === null ? 'Bitte eine Zahl eingeben.' : n < 100 ? 'Highfinishes gehen ab 100 los.' : finishError(n)
    if (err) {
      setErrors((e) => ({ ...e, finish: err }))
      return
    }
    void add('highFinish', n!, 'finish', () => setFinish(''))
  }

  function addShortLeg() {
    const n = parseNumber(darts)
    if (n === null || !Number.isInteger(n) || n < 9 || n > SHORTLEG_MAX_DARTS) {
      setErrors((e) => ({ ...e, darts: `Ein Shortleg hat 9 bis ${SHORTLEG_MAX_DARTS} Darts.` }))
      return
    }
    void add('shortLeg', n, 'darts', () => setDarts(''))
  }

  const onEnter = (action: () => void) => (e: KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      action()
    }
  }

  const sorted = entries
    ? [...entries].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)).slice(0, 20)
    : null

  return (
    <div className="stack">
      <section className="card stack">
        <Field label="Datum" error={errors.date} hint="Gilt für alle Einträge auf dieser Seite.">
          <input
            className="input"
            type="date"
            value={date}
            onChange={(e) => {
              setDate(e.target.value)
              clear('date')
            }}
          />
        </Field>
      </section>

      <section className="card stack">
        <h2 className="card-title">Highscores</h2>
        <Field label="Anzahl" error={errors.count}>
          <input
            className="input input-short"
            inputMode="numeric"
            value={count}
            onChange={(e) => {
              setCount(e.target.value)
              clear('count')
            }}
          />
        </Field>
        <div className="row">
          <button type="button" className="btn btn-primary" disabled={saving} onClick={() => addScore('score180')}>
            180er eintragen
          </button>
          <button type="button" className="btn btn-primary" disabled={saving} onClick={() => addScore('score162')}>
            162–167 eintragen
          </button>
        </div>
      </section>

      <section className="card stack">
        <h2 className="card-title">Highfinish</h2>
        <Field label="Finish (ab 100)" error={errors.finish}>
          <div className="inline-add">
            <input
              className="input input-short"
              inputMode="numeric"
              placeholder="z. B. 121"
              value={finish}
              onChange={(e) => {
                setFinish(e.target.value)
                clear('finish')
              }}
              onKeyDown={onEnter(addFinish)}
            />
            <button type="button" className="btn btn-primary" disabled={saving} onClick={addFinish}>
              Eintragen
            </button>
          </div>
        </Field>
      </section>

      <section className="card stack">
        <h2 className="card-title">Shortleg</h2>
        <Field label="Benötigte Darts" error={errors.darts} hint={`9 bis ${SHORTLEG_MAX_DARTS} Darts`}>
          <div className="inline-add">
            <input
              className="input input-short"
              inputMode="numeric"
              placeholder="z. B. 15"
              value={darts}
              onChange={(e) => {
                setDarts(e.target.value)
                clear('darts')
              }}
              onKeyDown={onEnter(addShortLeg)}
            />
            <button type="button" className="btn btn-primary" disabled={saving} onClick={addShortLeg}>
              Eintragen
            </button>
          </div>
        </Field>
      </section>

      <section className="stack">
        <h2 className="section-title">Zuletzt eingetragen</h2>
        {sorted === null ? (
          <p className="muted">Lädt …</p>
        ) : sorted.length === 0 ? (
          <p className="muted">Noch nichts eingetragen.</p>
        ) : (
          <ul className="list">
            {sorted.map((e) => (
              <li key={e.id} className="list-item">
                <div className="list-main">
                  <div className="list-title">{describeYearEntry(e)}</div>
                  <div className="muted small">{formatDay(e.date)}</div>
                </div>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Eintrag löschen"
                  title="Eintrag löschen"
                  onClick={() => {
                    if (window.confirm(`${describeYearEntry(e)} vom ${formatDay(e.date)} löschen?`)) {
                      void db.yearEntries.remove(e.id).catch(() => {})
                    }
                  }}
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {error ? <span className="error small">{error}</span> : hint && <span className="muted small">{hint}</span>}
    </label>
  )
}
