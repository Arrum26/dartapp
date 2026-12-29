import { useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useToast } from '../../components/Toast'
import { db, newId, nowIso, useGames, useOpponents } from '../../data/store'
import type { Game, GameType, Opponent } from '../../data/types'
import { toDateKey } from '../../lib/dates'
import { finishError } from '../../lib/finishes'
import { parseNumber } from '../../lib/format'
import { GAME_TYPES, lastMode } from '../../lib/games'

export function GameFormPage() {
  const { gameId } = useParams()
  const games = useGames()
  const opponents = useOpponents()
  if (games === null || opponents === null) return <p className="muted">Lädt …</p>
  const existing = gameId ? games.find((g) => g.id === gameId) : undefined
  if (gameId && !existing) return <p className="muted">Dieses Spiel gibt es nicht mehr.</p>
  return <GameForm key={gameId ?? 'neu'} existing={existing} opponents={opponents} defaultMode={lastMode(games)} />
}


/** Einstellungen, wenn das Formular in einem laufenden Training steckt */
export interface EmbeddedGame {
  trainingSessionId: string
  onSaved: () => void
  onSkip: () => void
}

type Draft = Record<
  | 'date'
  | 'opponent'
  | 'mode'
  | 'format'
  | 'setsWon'
  | 'setsLost'
  | 'legsWon'
  | 'legsLost'
  | 'average'
  | 'first9'
  | 'checkoutPct'
  | 'bestLeg'
  | 'highestFinish'
  | 'count180'
  | 'count171'
  | 'count140'
  | 'newFinish'
  | 'notes',
  string
> & { type: GameType; highFinishes: number[] }

const str = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(v).replace('.', ','))

export function GameForm({
  existing,
  opponents,
  defaultMode,
  embedded,
}: {
  existing?: Game
  opponents: Opponent[]
  defaultMode: string
  embedded?: EmbeddedGame
}) {
  const routerNavigate = useNavigate()
  const navigate = (to: string) => (embedded ? embedded.onSkip() : routerNavigate(to))
  const toast = useToast()
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [d, setD] = useState<Draft>(() => ({
    date: existing?.date ?? toDateKey(new Date()),
    opponent: existing ? (opponents.find((o) => o.id === existing.opponentId)?.name ?? '') : '',
    type: existing?.type ?? (embedded ? 'training' : 'liga'),
    mode: existing?.mode ?? defaultMode,
    format: existing?.format ?? '',
    setsWon: str(existing?.setsWon),
    setsLost: str(existing?.setsLost),
    legsWon: str(existing?.legsWon),
    legsLost: str(existing?.legsLost),
    average: str(existing?.average),
    first9: str(existing?.first9),
    checkoutPct: str(existing?.checkoutPct),
    bestLeg: str(existing?.bestLeg),
    highestFinish: str(existing?.highestFinish),
    count180: existing ? String(existing.count180) : '0',
    count171: existing ? String(existing.count171) : '0',
    count140: existing ? String(existing.count140) : '0',
    highFinishes: existing?.highFinishes ?? [],
    newFinish: '',
    notes: existing?.notes ?? '',
  }))

  const set = (key: keyof Draft) => (value: string) => {
    setD((prev) => ({ ...prev, [key]: value }))
    setErrors((e) => {
      if (!e[key]) return e
      const rest = { ...e }
      delete rest[key]
      return rest
    })
  }

  function addFinish() {
    const n = parseNumber(d.newFinish)
    const err = n === null ? 'Bitte eine Zahl eingeben.' : n < 100 ? 'Highfinishes gehen ab 100 los.' : finishError(n)
    if (err) {
      setErrors((e) => ({ ...e, newFinish: err }))
      return
    }
    setD((prev) => ({ ...prev, highFinishes: [...prev.highFinishes, n!].sort((a, b) => b - a), newFinish: '' }))
  }

  function validate(): { game: Game; opponentName: string } | null {
    const errs: Record<string, string> = {}
    const int = (key: keyof Draft, opts: { min: number; max?: number; optional?: boolean; label?: string }) => {
      const raw = String(d[key]).trim()
      if (raw === '') {
        if (!opts.optional) errs[key] = 'Bitte ausfüllen.'
        return null
      }
      const n = parseNumber(raw)
      if (n === null || !Number.isInteger(n)) errs[key] = 'Bitte eine ganze Zahl eingeben.'
      else if (n < opts.min || (opts.max !== undefined && n > opts.max))
        errs[key] = opts.max !== undefined ? `Erlaubt: ${opts.min} bis ${opts.max}.` : `Mindestens ${opts.min}.`
      else return n
      return null
    }
    const dec = (key: keyof Draft, min: number, max: number) => {
      const raw = String(d[key]).trim()
      if (raw === '') return null
      const n = parseNumber(raw)
      if (n === null) errs[key] = 'Bitte eine Zahl eingeben, z. B. 54,3.'
      else if (n < min || n > max) errs[key] = `Erlaubt: ${min} bis ${max}.`
      else return Math.round(n * 100) / 100
      return null
    }

    if (!d.date) errs.date = 'Bitte ein Datum wählen.'
    const opponentName = d.opponent.trim()
    if (!opponentName) errs.opponent = 'Bitte den Gegner eintragen.'

    const setsWon = int('setsWon', { min: 0, max: 99, optional: true })
    const setsLost = int('setsLost', { min: 0, max: 99, optional: true })
    if ((d.setsWon.trim() === '') !== (d.setsLost.trim() === '')) {
      errs.setsLost = 'Sets bitte für beide Seiten eintragen oder beide leer lassen.'
    }
    const legsWon = int('legsWon', { min: 0, max: 999 })
    const legsLost = int('legsLost', { min: 0, max: 999 })
    const average = dec('average', 0, 180)
    const first9 = dec('first9', 0, 180)
    const checkoutPct = dec('checkoutPct', 0, 100)
    const bestLeg = int('bestLeg', { min: 9, max: 999, optional: true })
    let highestFinish = int('highestFinish', { min: 2, max: 170, optional: true })
    if (highestFinish !== null) {
      const fe = finishError(highestFinish)
      if (fe) {
        errs.highestFinish = fe
        highestFinish = null
      }
    }
    const maxHigh = d.highFinishes.length ? Math.max(...d.highFinishes) : null
    if (highestFinish === null && !errs.highestFinish && maxHigh !== null) highestFinish = maxHigh
    if (highestFinish !== null && maxHigh !== null && highestFinish < maxHigh) {
      errs.highestFinish = `Das höchste Finish muss mindestens ${maxHigh} sein (siehe Highfinishes).`
    }
    const count180 = int('count180', { min: 0, max: 99 }) ?? 0
    const count171 = int('count171', { min: 0, max: 99 }) ?? 0
    const count140 = int('count140', { min: 0, max: 99 }) ?? 0

    setErrors(errs)
    if (Object.keys(errs).length) return null

    return {
      opponentName,
      game: {
        id: existing?.id ?? newId(),
        date: d.date,
        opponentId: '',
        type: d.type,
        mode: d.mode.trim(),
        format: d.format.trim(),
        setsWon,
        setsLost,
        legsWon: legsWon!,
        legsLost: legsLost!,
        average,
        first9,
        checkoutPct,
        bestLeg,
        highestFinish,
        count180,
        count171,
        count140,
        highFinishes: d.highFinishes,
        notes: d.notes.trim(),
        createdAt: existing?.createdAt ?? nowIso(),
        ...(embedded ? { trainingSessionId: embedded.trainingSessionId } : existing?.trainingSessionId ? { trainingSessionId: existing.trainingSessionId } : {}),
      },
    }
  }

  async function save() {
    const checked = validate()
    if (!checked) {
      toast('Bitte die markierten Felder prüfen.', 'error')
      return
    }
    setSaving(true)
    try {
      let opp = opponents.find((o) => o.name.toLowerCase() === checked.opponentName.toLowerCase())
      if (!opp) {
        opp = { id: newId(), name: checked.opponentName, createdAt: nowIso() }
        await db.opponents.put(opp)
      }
      await db.games.put({ ...checked.game, opponentId: opp.id })
      toast(existing ? 'Spiel gespeichert' : `Spiel gegen ${opp.name} eingetragen`)
      if (embedded) embedded.onSaved()
      else routerNavigate('/spiele/liste')
    } catch {
      setSaving(false)
    }
  }

  async function remove() {
    if (!existing || !window.confirm('Dieses Spiel wirklich löschen?')) return
    try {
      await db.games.remove(existing.id)
      toast('Spiel gelöscht')
      routerNavigate('/spiele/liste')
    } catch {
      // Fehler wird angezeigt
    }
  }

  const field = (key: keyof Draft, label: string, props: { hint?: string; decimal?: boolean; short?: boolean } = {}) => (
    <Field label={label} error={errors[key]} hint={props.hint}>
      <input
        className={`input${props.short ? ' input-short' : ''}`}
        inputMode={props.decimal ? 'decimal' : 'numeric'}
        value={String(d[key])}
        onChange={(e) => set(key)(e.target.value)}
        aria-invalid={!!errors[key]}
      />
    </Field>
  )

  return (
    <div className="stack">
      {!embedded && (
        <button type="button" className="link-btn" onClick={() => navigate('/spiele/liste')}>
          ← Alle Spiele
        </button>
      )}

      <section className="card stack">
        <h2 className="card-title">{existing ? 'Spiel bearbeiten' : 'Spiel eintragen'}</h2>
        {embedded && <p className="muted small">Wird auch unter Spiele gespeichert und zählt in die Spiel-Statistik.</p>}
        <div className="form-grid">
          <Field label="Datum" error={errors.date}>
            <input className="input" type="date" value={d.date} onChange={(e) => set('date')(e.target.value)} />
          </Field>
          <Field label="Gegner" error={errors.opponent} hint="Neue Namen werden automatisch gespeichert.">
            <input
              className="input"
              list="opponent-list"
              value={d.opponent}
              maxLength={80}
              onChange={(e) => set('opponent')(e.target.value)}
              aria-invalid={!!errors.opponent}
            />
            <datalist id="opponent-list">
              {opponents.map((o) => (
                <option key={o.id} value={o.name} />
              ))}
            </datalist>
          </Field>
        </div>
        <fieldset className="field">
          <legend className="field-label">Art des Spiels</legend>
          <div className="chips">
            {GAME_TYPES.map((t) => (
              <button
                key={t.value}
                type="button"
                className={`chip${d.type === t.value ? ' selected' : ''}`}
                aria-pressed={d.type === t.value}
                onClick={() => setD({ ...d, type: t.value })}
              >
                {t.label}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="form-grid">
          <Field label="Spielmodus">
            <input
              className="input"
              list="mode-list"
              value={d.mode}
              maxLength={40}
              onChange={(e) => set('mode')(e.target.value)}
            />
            <datalist id="mode-list">
              {['501', '301', '701', 'Cricket'].map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
          </Field>
          <Field label="Format (optional)" hint="z. B. Best of 5 Sets oder First to 6 Legs">
            <input className="input" value={d.format} maxLength={60} onChange={(e) => set('format')(e.target.value)} />
          </Field>
        </div>
      </section>

      <section className="card stack">
        <h3 className="card-title">Ergebnis</h3>
        <div className="form-grid form-grid-4">
          {field('setsWon', 'Sets gewonnen', { hint: 'leer lassen, wenn ohne Sets' })}
          {field('setsLost', 'Sets verloren')}
          {field('legsWon', 'Legs gewonnen')}
          {field('legsLost', 'Legs verloren')}
        </div>
      </section>

      <section className="card stack">
        <h3 className="card-title">Statistik</h3>
        <div className="form-grid form-grid-3">
          {field('average', 'Average', { decimal: true })}
          {field('first9', 'First 9', { decimal: true })}
          {field('checkoutPct', 'Doppelquote in %', { decimal: true })}
          {field('bestLeg', 'Bestes Leg (Darts)')}
          {field('highestFinish', 'Höchstes Finish', { hint: 'leer = höchstes Highfinish' })}
        </div>
      </section>

      <section className="card stack">
        <h3 className="card-title">Highlights</h3>
        <div className="form-grid form-grid-3">
          {field('count180', '180er', { short: true })}
          {field('count171', '171+ (171–177)', { short: true })}
          {field('count140', '140+ (140–170)', { short: true })}
        </div>
        <Field label="Highfinishes (ab 100)" error={errors.newFinish}>
          <div className="inline-add">
            <input
              className="input input-short"
              inputMode="numeric"
              value={d.newFinish}
              placeholder="z. B. 121"
              onChange={(e) => set('newFinish')(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  addFinish()
                }
              }}
            />
            <button type="button" className="btn" onClick={addFinish}>
              Hinzufügen
            </button>
          </div>
        </Field>
        {d.highFinishes.length > 0 && (
          <div className="chips">
            {d.highFinishes.map((f, i) => (
              <button
                key={`${f}-${i}`}
                type="button"
                className="chip selected"
                title="Entfernen"
                onClick={() => setD({ ...d, highFinishes: d.highFinishes.filter((_, j) => j !== i) })}
              >
                {f} ✕
              </button>
            ))}
          </div>
        )}
        <Field label="Notiz (optional)">
          <textarea
            className="input"
            rows={2}
            maxLength={500}
            value={d.notes}
            onChange={(e) => set('notes')(e.target.value)}
          />
        </Field>
      </section>

      <div className="row sticky-actions">
        {existing && (
          <button type="button" className="btn btn-danger" onClick={() => void remove()}>
            Löschen
          </button>
        )}
        <span className="grow" />
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            if (embedded && !window.confirm('Dieses Spiel überspringen? Es wird nichts eingetragen.')) return
            navigate('/spiele/liste')
          }}
        >
          {embedded ? 'Überspringen' : 'Abbrechen'}
        </button>
        <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void save()}>
          Speichern
        </button>
      </div>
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
