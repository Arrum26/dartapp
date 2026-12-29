import { useState } from 'react'
import { BarChart, LineChart } from '../../components/Charts'
import { Delta, MonthPicker, RangePicker, Tile } from '../../components/StatBits'
import {
  EXERCISES,
  aggregate,
  describeParams,
  getExercise,
  metricOf,
  paramsFromVariant,
  variantKey,
} from '../../data/exercises'
import { useExerciseResults, useTrainingSessions } from '../../data/store'
import type { ExerciseDef, ExerciseResult } from '../../data/types'
import {
  inRange,
  monthKey,
  monthLabel,
  monthShort,
  monthsUntil,
  rangeBounds,
  shiftMonth,
  type DateRange,
} from '../../lib/dates'
import { formatDateTime, formatDuration, formatNumber, formatResult } from '../../lib/format'
import { sum } from '../../lib/stats'

function valueFormat(ex: ExerciseDef): (v: number) => string {
  return isPercentLike(ex) ? (v) => `${formatNumber(v)} %` : (v) => formatNumber(v)
}

/** Werte in Prozent (Trefferquote, Quote, Siegquote) */
const isPercentLike = (ex: ExerciseDef) => ['percent', 'ratio', 'winloss'].includes(ex.result.kind)

function unitLabel(ex: ExerciseDef): string {
  if (ex.result.kind === 'winloss') return 'Siegquote'
  if (ex.result.kind === 'ratio') return 'Quote'
  if (ex.result.kind === 'number') return 'Erreichte Zahl'
  return ex.result.kind === 'percent' ? 'Trefferquote' : ex.result.kind === 'hits' ? 'Treffer' : 'Punkte'
}

/** "37 von 52 geschafft" */
function ratioTotals(list: ExerciseResult[]): string {
  const made = sum(list.map((r) => r.value))
  const tried = sum(list.map((r) => r.attempts ?? 0))
  return `${formatNumber(made)} von ${formatNumber(tried)} geschafft`
}

/** "5 Siege, 3 Niederlagen" */
function winLossTotals(list: ExerciseResult[]): string {
  const wins = list.filter((r) => r.value === 1).length
  const losses = list.length - wins
  return `${wins} ${wins === 1 ? 'Sieg' : 'Siege'}, ${losses} ${losses === 1 ? 'Niederlage' : 'Niederlagen'}`
}

/** "3:25 h" */
function formatHours(sec: number): string {
  const h = Math.floor(sec / 3600)
  const m = Math.round((sec % 3600) / 60)
  return `${h}:${String(m).padStart(2, '0')} h`
}

export function TrainingStatsPage() {
  const results = useExerciseResults()
  const sessions = useTrainingSessions()
  const [exerciseId, setExerciseId] = useState(EXERCISES[0].id)
  const [variantChoice, setVariantChoice] = useState<string | null>(null)
  const [range, setRange] = useState<DateRange>({ preset: '3m', from: '', to: '' })
  const [currentMonth] = useState(() => monthKey(new Date()))
  const [month, setMonth] = useState(currentMonth)

  if (results === null || sessions === null) return <p className="muted">Lädt …</p>

  const ex = getExercise(exerciseId)!
  const fmt = valueFormat(ex)
  const exResults = results.filter((r) => r.exerciseId === ex.id)

  // Varianten nach letzter Nutzung sortiert
  const variants: string[] = []
  if (ex.splitStats) {
    for (const r of [...exResults].sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
      const k = variantKey(ex, r.params)
      if (!variants.includes(k)) variants.push(k)
    }
  }
  const variant = ex.splitStats ? (variantChoice && variants.includes(variantChoice) ? variantChoice : variants[0]) : ''
  const variantName = ex.splitStats && variant ? describeParams(ex, paramsFromVariant(ex, variant)) : ''
  const ofVariant = exResults.filter((r) => !ex.splitStats || variantKey(ex, r.params) === variant)

  const bounds = rangeBounds(range)
  const inRangeResults = ofVariant
    .filter((r) => inRange(new Date(r.createdAt).getTime(), bounds))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const isWinLoss = ex.result.kind === 'winloss'
  const withMetric = inRangeResults
    .map((r) => ({ r, v: metricOf(ex, r) }))
    .filter((x): x is { r: ExerciseResult; v: number } => x.v !== null)
  // Bei gewonnen/verloren zeigt der Verlauf die Siegquote bis zu jedem Spiel.
  const chartPoints = withMetric.map((x, i) => ({
    t: new Date(x.r.createdAt).getTime(),
    v: isWinLoss ? (withMetric.slice(0, i + 1).reduce((s, y) => s + y.v, 0) / (i + 1)) : x.v,
  }))
  const values = withMetric.map((x) => x.v)
  const avg = aggregate(ex, inRangeResults)
  const latest = withMetric[withMetric.length - 1]

  const title = `${ex.name}${variantName ? ` · ${variantName}` : ''}`

  return (
    <div className="stack-lg">
      <section className="stack">
        <h2 className="section-title">Verlauf</h2>
        <div className="filter-row">
          <label className="field field-inline">
            <span className="field-label">Übung</span>
            <select
              className="input select"
              value={exerciseId}
              onChange={(e) => {
                setExerciseId(e.target.value)
                setVariantChoice(null)
              }}
            >
              {EXERCISES.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          </label>
          {ex.splitStats && variants.length > 0 && (
            <label className="field field-inline">
              <span className="field-label">Variante</span>
              <select className="input select" value={variant} onChange={(e) => setVariantChoice(e.target.value)}>
                {variants.map((v) => (
                  <option key={v} value={v}>
                    {describeParams(ex, paramsFromVariant(ex, v))}
                  </option>
                ))}
              </select>
            </label>
          )}
          <RangePicker value={range} onChange={setRange} />
        </div>

        {withMetric.length === 0 || avg === null ? (
          <div className="card">
            <p className="muted">Für {title} gibt es in diesem Zeitraum noch keine Einträge.</p>
          </div>
        ) : (
          <>
            <div className="tiles">
              <Tile label="Einträge" value={String(inRangeResults.length)} />
              <Tile
                label={ex.result.kind === 'ratio' ? 'Quote gesamt' : isWinLoss ? 'Siegquote' : 'Durchschnitt'}
                value={fmt(avg)}
                sub={
                  ex.result.kind === 'ratio' ? ratioTotals(inRangeResults) : isWinLoss ? winLossTotals(inRangeResults) : undefined
                }
              />
              {!isWinLoss && <Tile label="Bestwert" value={fmt(Math.max(...values))} />}
              <Tile
                label={isWinLoss ? 'Letztes Spiel' : 'Letzter Wert'}
                value={isWinLoss ? formatResult(ex, latest.r) : fmt(latest.v)}
                sub={formatDateTime(latest.r.createdAt)}
              />
            </div>
            <div className="card">
              <h3 className="chart-title">
                {title}: {isWinLoss ? 'Siegquote im Verlauf' : `${unitLabel(ex)} je Eintrag`}
              </h3>
              <LineChart
                ariaLabel={`${title}, ${withMetric.length} Einträge, Durchschnitt ${fmt(avg)}`}
                points={chartPoints}
                format={fmt}
                reference={withMetric.length > 1 ? { value: avg, label: `Ø ${fmt(avg)}` } : undefined}
              />
            </div>
            <EntriesTable ex={ex} entries={inRangeResults} />
          </>
        )}
      </section>

      <MonthlySection
        results={results}
        sessions={sessions}
        month={month}
        setMonth={setMonth}
        maxMonth={currentMonth}
        ex={ex}
        variant={variant}
        title={title}
      />
    </div>
  )
}

function EntriesTable({ ex, entries }: { ex: ExerciseDef; entries: ExerciseResult[] }) {
  const [all, setAll] = useState(false)
  const sorted = [...entries].reverse()
  const shown = all ? sorted : sorted.slice(0, 10)
  return (
    <details className="card">
      <summary>Alle Einträge als Tabelle ({entries.length})</summary>
      <table className="table">
        <thead>
          <tr>
            <th>Datum</th>
            <th className="num">Ergebnis</th>
            <th className="num">Dauer</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => (
            <tr key={r.id}>
              <td>{formatDateTime(r.createdAt)}</td>
              <td className="num">{formatResult(ex, r)}</td>
              <td className="num">{r.durationSec !== null ? formatDuration(r.durationSec) : '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!all && sorted.length > 10 && (
        <button type="button" className="link-btn" onClick={() => setAll(true)}>
          Alle {sorted.length} anzeigen
        </button>
      )}
    </details>
  )
}

interface MonthlyProps {
  results: ExerciseResult[]
  sessions: { startedAt: string; totalSec: number }[]
  month: string
  setMonth: (m: string) => void
  maxMonth: string
  ex: ExerciseDef
  variant: string | undefined
  title: string
}

function MonthlySection({ results, sessions, month, setMonth, maxMonth, ex, variant, title }: MonthlyProps) {
  const prev = shiftMonth(month, -1)
  const inMonth = (iso: string, m: string) => monthKey(iso) === m

  const sessThis = sessions.filter((s) => inMonth(s.startedAt, month))
  const sessPrev = sessions.filter((s) => inMonth(s.startedAt, prev))
  const resThis = results.filter((r) => inMonth(r.createdAt, month))
  const resPrev = results.filter((r) => inMonth(r.createdAt, prev))

  // Zeilen: je Übung (und Variante, wo getrennt ausgewertet wird)
  const groups = new Map<string, { ex: ExerciseDef; variant: string; cur: ExerciseResult[]; prev: ExerciseResult[] }>()
  for (const [list, which] of [
    [resThis, 'cur'],
    [resPrev, 'prev'],
  ] as const) {
    for (const r of list) {
      const e = getExercise(r.exerciseId)
      if (!e) continue
      const v = variantKey(e, r.params)
      const key = `${e.id}#${v}`
      let g = groups.get(key)
      if (!g) groups.set(key, (g = { ex: e, variant: v, cur: [], prev: [] }))
      g[which].push(r)
    }
  }
  const rows = [...groups.values()].sort(
    (a, b) => EXERCISES.indexOf(a.ex) - EXERCISES.indexOf(b.ex) || a.variant.localeCompare(b.variant),
  )

  // Säulen: Monatsdurchschnitt der oben gewählten Übung
  const fmt = valueFormat(ex)
  const months = monthsUntil(month, 12)
  const bars = months.map((m) => {
    const vals = results.filter(
      (r) =>
        r.exerciseId === ex.id && (!ex.splitStats || variantKey(ex, r.params) === variant) && inMonth(r.createdAt, m),
    )
    const avg = aggregate(ex, vals)
    return {
      key: m,
      label: monthShort(m, m.endsWith('-01')),
      title: monthLabel(m),
      value: avg,
      highlight: m === month,
      detail: vals.length ? `${vals.length} ${vals.length === 1 ? 'Eintrag' : 'Einträge'}` : undefined,
    }
  })
  const hasBars = bars.some((b) => b.value !== null)

  return (
    <section className="stack">
      <div className="section-head">
        <h2 className="section-title">Monatsauswertung</h2>
        <MonthPicker value={month} onChange={setMonth} max={maxMonth} />
      </div>

      <div className="tiles">
        <div className="tile">
          <div className="tile-label">Trainings</div>
          <div className="tile-value">{sessThis.length}</div>
          <Delta current={sessThis.length} previous={sessPrev.length} format={(v) => formatNumber(v)} />
        </div>
        <div className="tile">
          <div className="tile-label">Trainingszeit</div>
          <div className="tile-value">{formatHours(sum(sessThis.map((s) => s.totalSec)))}</div>
          <Delta
            current={sum(sessThis.map((s) => s.totalSec))}
            previous={sum(sessPrev.map((s) => s.totalSec))}
            format={formatHours}
          />
        </div>
        <div className="tile">
          <div className="tile-label">Eingetragene Übungen</div>
          <div className="tile-value">{resThis.length}</div>
          <Delta current={resThis.length} previous={resPrev.length} format={(v) => formatNumber(v)} />
        </div>
      </div>
      <p className="muted small">Veränderung jeweils zum {monthLabel(prev)}.</p>

      {rows.length === 0 ? (
        <div className="card">
          <p className="muted">
            Im {monthLabel(month)} und im Vormonat wurden keine Übungen eingetragen.
          </p>
        </div>
      ) : (
        <div className="card table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Übung</th>
                <th className="num">Ø {monthShort(month)}</th>
                <th className="num">Ø {monthShort(prev)}</th>
                <th className="num">Veränderung</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((g) => {
                const f = valueFormat(g.ex)
                const cur = aggregate(g.ex, g.cur)
                const before = aggregate(g.ex, g.prev)
                const v = g.ex.splitStats ? describeParams(g.ex, paramsFromVariant(g.ex, g.variant)) : ''
                return (
                  <tr key={`${g.ex.id}#${g.variant}`}>
                    <td>
                      {g.ex.name}
                      {v && <span className="muted"> · {v}</span>}
                    </td>
                    <td className="num">
                      {cur !== null ? f(cur) : '–'}
                      {g.cur.length > 0 && <span className="muted small"> ({g.cur.length})</span>}
                    </td>
                    <td className="num">
                      {before !== null ? f(before) : '–'}
                      {g.prev.length > 0 && <span className="muted small"> ({g.prev.length})</span>}
                    </td>
                    <td className="num">
                      <Delta
                        current={cur}
                        previous={before}
                        format={isPercentLike(g.ex) ? (v) => `${formatNumber(v)} Pkt.` : f}
                      />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <p className="muted small table-note">In Klammern: Anzahl der Einträge.</p>
        </div>
      )}

      <div className="card">
        <h3 className="chart-title">{title}: Durchschnitt pro Monat</h3>
        {hasBars ? (
          <BarChart bars={bars} format={fmt} ariaLabel={`${title}, Durchschnitt pro Monat, letzte 12 Monate`} />
        ) : (
          <p className="muted">Für diese Übung gibt es in den letzten 12 Monaten keine Einträge.</p>
        )}
      </div>
    </section>
  )
}
