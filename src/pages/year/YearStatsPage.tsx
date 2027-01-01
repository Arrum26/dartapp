import { useState } from 'react'
import { BarChart, type Bar } from '../../components/Charts'
import { Tile } from '../../components/StatBits'
import { useYearEntries } from '../../data/store'
import type { YearEntry, YearEntryKind } from '../../data/types'
import { formatDay, monthLabel, monthShort } from '../../lib/dates'
import { formatNumber } from '../../lib/format'
import { mean } from '../../lib/stats'
import { countOf, yearOf } from '../../lib/year'

const KINDS: YearEntryKind[] = ['score180', 'score162', 'highFinish', 'shortLeg']
const CHART_LABELS: Record<YearEntryKind, string> = {
  score180: '180er',
  score162: '162–167',
  highFinish: 'Highfinishes',
  shortLeg: 'Shortlegs',
}

/** "Vorjahr: 12" */
const prevText = (n: number) => `Vorjahr: ${formatNumber(n)}`

/** Auswertung der Jahresübersicht: Highscores, Highfinishes und Shortlegs je Jahr */
export function YearStatsPage() {
  const entries = useYearEntries()
  const [thisYear] = useState(() => new Date().getFullYear())
  const [yearChoice, setYearChoice] = useState<number | null>(null)
  const [kind, setKind] = useState<YearEntryKind>('score180')

  if (entries === null) return <p className="muted">Lädt …</p>

  const years = [...new Set([thisYear, ...entries.map(yearOf)])].sort((a, b) => b - a)
  const year = yearChoice ?? thisYear
  const inYear = entries.filter((e) => yearOf(e) === year)
  const inPrev = entries.filter((e) => yearOf(e) === year - 1)
  const hasPrev = inPrev.length > 0

  const finishes = inYear.filter((e) => e.kind === 'highFinish').map((e) => e.value)
  const legs = inYear.filter((e) => e.kind === 'shortLeg').map((e) => e.value)
  const avgFinish = mean(finishes)
  const avgLeg = mean(legs)

  const bars: Bar[] = Array.from({ length: 12 }, (_, i) => {
    const key = `${year}-${String(i + 1).padStart(2, '0')}`
    const n = countOf(
      inYear.filter((e) => e.date.startsWith(key)),
      kind,
    )
    return { key, label: monthShort(key), value: n, title: monthLabel(key) }
  })

  return (
    <div className="stack-lg">
      <section className="stack">
        <div className="filter-row">
          <label className="field field-inline">
            <span className="field-label">Jahr</span>
            <select className="input select" value={year} onChange={(e) => setYearChoice(Number(e.target.value))}>
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>
        </div>

        {inYear.length === 0 ? (
          <div className="card">
            <p className="muted">Für {year} ist noch nichts eingetragen. Das geht unter „Eintragungen“.</p>
          </div>
        ) : (
          <div className="tiles">
            <Tile
              label="180er"
              value={formatNumber(countOf(inYear, 'score180'))}
              sub={hasPrev ? prevText(countOf(inPrev, 'score180')) : undefined}
            />
            <Tile
              label="162–167"
              value={formatNumber(countOf(inYear, 'score162'))}
              sub={hasPrev ? prevText(countOf(inPrev, 'score162')) : undefined}
            />
            <Tile
              label="Highfinishes"
              value={formatNumber(finishes.length)}
              sub={hasPrev ? prevText(countOf(inPrev, 'highFinish')) : undefined}
            />
            <Tile
              label="Höchstes Finish"
              value={finishes.length ? String(Math.max(...finishes)) : '–'}
              sub={avgFinish !== null ? `Ø ${formatNumber(avgFinish)}` : undefined}
            />
            <Tile
              label="Shortlegs"
              value={formatNumber(legs.length)}
              sub={hasPrev ? prevText(countOf(inPrev, 'shortLeg')) : undefined}
            />
            <Tile
              label="Bestes Leg"
              value={legs.length ? `${Math.min(...legs)} Darts` : '–'}
              sub={avgLeg !== null ? `Ø ${formatNumber(avgLeg)} Darts` : undefined}
            />
          </div>
        )}
      </section>

      {inYear.length > 0 && (
        <>
          <section className="card stack-sm">
            <div className="chart-head">
              <h3 className="chart-title">
                {CHART_LABELS[kind]} pro Monat {year}
              </h3>
              <div className="chips chips-small" role="group" aria-label="Kennzahl">
                {KINDS.map((k) => (
                  <button
                    key={k}
                    type="button"
                    className={`chip${kind === k ? ' selected' : ''}`}
                    aria-pressed={kind === k}
                    onClick={() => setKind(k)}
                  >
                    {CHART_LABELS[k]}
                  </button>
                ))}
              </div>
            </div>
            <BarChart bars={bars} format={(v) => formatNumber(v)} ariaLabel={`${CHART_LABELS[kind]} pro Monat im Jahr ${year}`} />
          </section>

          <FinishList entries={inYear.filter((e) => e.kind === 'highFinish')} year={year} />
          <ShortLegList entries={inYear.filter((e) => e.kind === 'shortLeg')} year={year} />
        </>
      )}
    </div>
  )
}

/** Alle Highfinishes des Jahres, höchstes zuerst */
function FinishList({ entries, year }: { entries: YearEntry[]; year: number }) {
  if (entries.length === 0) return null
  const byValue = new Map<number, YearEntry[]>()
  for (const e of entries) byValue.set(e.value, [...(byValue.get(e.value) ?? []), e])
  const rows = [...byValue.entries()].sort((a, b) => b[0] - a[0])
  return (
    <section className="card table-wrap">
      <h3 className="chart-title">
        Highfinishes {year}
      </h3>
      <table className="table">
        <thead>
          <tr>
            <th>Finish</th>
            <th className="num">Anzahl</th>
            <th>Daten</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([value, list]) => (
            <tr key={value}>
              <td>
                <strong>{value}</strong>
              </td>
              <td className="num">{list.length}</td>
              <td className="muted small">{sortedDays(list)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

/** Shortlegs des Jahres, nach Darts gruppiert */
function ShortLegList({ entries, year }: { entries: YearEntry[]; year: number }) {
  if (entries.length === 0) return null
  const byDarts = new Map<number, YearEntry[]>()
  for (const e of entries) byDarts.set(e.value, [...(byDarts.get(e.value) ?? []), e])
  const rows = [...byDarts.entries()].sort((a, b) => a[0] - b[0])
  return (
    <section className="card table-wrap">
      <h3 className="chart-title">Shortlegs {year}</h3>
      <table className="table">
        <thead>
          <tr>
            <th>Darts</th>
            <th className="num">Anzahl</th>
            <th>Daten</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([darts, list]) => (
            <tr key={darts}>
              <td>
                <strong>{darts} Darts</strong>
              </td>
              <td className="num">{list.length}</td>
              <td className="muted small">{sortedDays(list)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

const sortedDays = (list: YearEntry[]) =>
  [...list]
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((e) => formatDay(e.date))
    .join(', ')
