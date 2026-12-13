import { useState } from 'react'
import { BarChart, LineChart } from '../../components/Charts'
import { Delta, MonthPicker, RangePicker, Tile } from '../../components/StatBits'
import { useGames, useOpponents } from '../../data/store'
import type { Game } from '../../data/types'
import {
  fromDateKey,
  inRange,
  monthKey,
  monthLabel,
  monthShort,
  monthsUntil,
  rangeBounds,
  shiftMonth,
  type DateRange,
} from '../../lib/dates'
import { formatNumber } from '../../lib/format'
import { fmtAvg, fmtPct, fmtPts, outcome } from '../../lib/games'
import { mean, present, sum } from '../../lib/stats'

type Metric = 'average' | 'first9' | 'checkoutPct'

const METRICS: { value: Metric; label: string; format: (v: number) => string }[] = [
  { value: 'average', label: 'Average', format: fmtAvg },
  { value: 'first9', label: 'First 9', format: fmtAvg },
  { value: 'checkoutPct', label: 'Doppelquote', format: fmtPct },
]

const metricMean = (games: Game[], m: Metric) => mean(present(games.map((g) => g[m])))
const winRate = (games: Game[]) =>
  games.length ? (games.filter((g) => outcome(g) === 'win').length / games.length) * 100 : null

export function GameStatsPage() {
  const games = useGames()
  const opponents = useOpponents()
  const [range, setRange] = useState<DateRange>({ preset: '12m', from: '', to: '' })
  const [metric, setMetric] = useState<Metric>('average')
  const [currentMonth] = useState(() => monthKey(new Date()))
  const [month, setMonth] = useState(currentMonth)

  if (games === null || opponents === null) return <p className="muted">Lädt …</p>

  const nameOf = new Map(opponents.map((o) => [o.id, o.name]))
  const bounds = rangeBounds(range)
  const inR = games
    .filter((g) => inRange(fromDateKey(g.date).getTime(), bounds))
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))

  const wins = inR.filter((g) => outcome(g) === 'win').length
  const losses = inR.filter((g) => outcome(g) === 'loss').length
  const highest = present(inR.map((g) => g.highestFinish))
  const bestLegs = present(inR.map((g) => g.bestLeg))
  const m = METRICS.find((x) => x.value === metric)!
  const points = inR
    .filter((g) => g[metric] !== null)
    .map((g, i) => ({
      // Mehrere Spiele am selben Tag leicht versetzen, damit sie nicht übereinander liegen
      t: fromDateKey(g.date).getTime() + (i % 24) * 60_000,
      v: g[metric]!,
      detail: `gegen ${nameOf.get(g.opponentId) ?? '?'}`,
    }))
  const metricAvg = metricMean(inR, metric)

  return (
    <div className="stack-lg">
      <section className="stack">
        <h2 className="section-title">Überblick</h2>
        <RangePicker value={range} onChange={setRange} />
        {inR.length === 0 ? (
          <div className="card">
            <p className="muted">In diesem Zeitraum gibt es noch keine Spiele.</p>
          </div>
        ) : (
          <>
            <div className="tiles">
              <Tile label="Spiele" value={String(inR.length)} sub={`${wins} Siege · ${losses} Niederlagen`} />
              <Tile label="Siegquote" value={fmtPct(winRate(inR)!)} />
              <Tile label="Ø Average" value={opt(metricMean(inR, 'average'), fmtAvg)} />
              <Tile label="Ø First 9" value={opt(metricMean(inR, 'first9'), fmtAvg)} />
              <Tile label="Ø Doppelquote" value={opt(metricMean(inR, 'checkoutPct'), fmtPct)} />
              <Tile label="180er" value={String(sum(inR.map((g) => g.count180)))} />
              <Tile label="Höchstes Finish" value={highest.length ? String(Math.max(...highest)) : '–'} />
              <Tile label="Bestes Leg" value={bestLegs.length ? `${Math.min(...bestLegs)} Darts` : '–'} />
            </div>

            <div className="card stack-sm">
              <div className="chart-head">
                <h3 className="chart-title">{m.label} je Spiel</h3>
                <div className="chips chips-small" role="group" aria-label="Kennzahl">
                  {METRICS.map((x) => (
                    <button
                      key={x.value}
                      type="button"
                      className={`chip${metric === x.value ? ' selected' : ''}`}
                      aria-pressed={metric === x.value}
                      onClick={() => setMetric(x.value)}
                    >
                      {x.label}
                    </button>
                  ))}
                </div>
              </div>
              {points.length === 0 ? (
                <p className="muted">Für {m.label} wurde in diesem Zeitraum nichts eingetragen.</p>
              ) : (
                <LineChart
                  points={points}
                  format={m.format}
                  ariaLabel={`${m.label} je Spiel, ${points.length} Spiele`}
                  reference={points.length > 1 && metricAvg !== null ? { value: metricAvg, label: `Ø ${m.format(metricAvg)}` } : undefined}
                />
              )}
            </div>
          </>
        )}
      </section>

      <MonthlyGames games={games} month={month} setMonth={setMonth} maxMonth={currentMonth} metric={metric} />

      <OpponentRecord games={games} nameOf={nameOf} />
    </div>
  )
}

function opt(v: number | null, f: (v: number) => string) {
  return v === null ? '–' : f(v)
}

function MonthlyGames({
  games,
  month,
  setMonth,
  maxMonth,
  metric,
}: {
  games: Game[]
  month: string
  setMonth: (m: string) => void
  maxMonth: string
  metric: Metric
}) {
  const prev = shiftMonth(month, -1)
  const of = (mk: string) => games.filter((g) => monthKey(g.date) === mk)
  const cur = of(month)
  const before = of(prev)
  const m = METRICS.find((x) => x.value === metric)!

  const rows: {
    label: string
    cur: number | null
    prev: number | null
    format: (v: number) => string
    deltaFormat?: (v: number) => string
  }[] = [
    { label: 'Spiele', cur: cur.length, prev: before.length, format: (v) => formatNumber(v) },
    { label: 'Siegquote', cur: winRate(cur), prev: winRate(before), format: fmtPct, deltaFormat: fmtPts },
    { label: 'Ø Average', cur: metricMean(cur, 'average'), prev: metricMean(before, 'average'), format: fmtAvg },
    { label: 'Ø First 9', cur: metricMean(cur, 'first9'), prev: metricMean(before, 'first9'), format: fmtAvg },
    {
      label: 'Ø Doppelquote',
      cur: metricMean(cur, 'checkoutPct'),
      prev: metricMean(before, 'checkoutPct'),
      format: fmtPct,
      deltaFormat: fmtPts,
    },
    {
      label: '180er',
      cur: sum(cur.map((g) => g.count180)),
      prev: sum(before.map((g) => g.count180)),
      format: (v) => formatNumber(v),
    },
    {
      label: 'Highfinishes',
      cur: sum(cur.map((g) => g.highFinishes.length)),
      prev: sum(before.map((g) => g.highFinishes.length)),
      format: (v) => formatNumber(v),
    },
  ]

  const bars = monthsUntil(month, 12).map((mk) => {
    const list = of(mk)
    const v = metricMean(list, metric)
    return {
      key: mk,
      label: monthShort(mk, mk.endsWith('-01')),
      title: monthLabel(mk),
      value: v,
      highlight: mk === month,
      detail: list.length ? `${list.length} ${list.length === 1 ? 'Spiel' : 'Spiele'}` : undefined,
    }
  })

  return (
    <section className="stack">
      <div className="section-head">
        <h2 className="section-title">Monatsauswertung</h2>
        <MonthPicker value={month} onChange={setMonth} max={maxMonth} />
      </div>
      <div className="card table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Kennzahl</th>
              <th className="num">{monthShort(month)}</th>
              <th className="num">{monthShort(prev)}</th>
              <th className="num">Veränderung</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label}>
                <td>{r.label}</td>
                <td className="num">{opt(r.cur, r.format)}</td>
                <td className="num">{opt(r.prev, r.format)}</td>
                <td className="num">
                  <Delta current={r.cur} previous={r.prev} format={r.deltaFormat ?? r.format} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="card">
        <h3 className="chart-title">Ø {m.label} pro Monat</h3>
        {bars.some((b) => b.value !== null) ? (
          <BarChart bars={bars} format={m.format} ariaLabel={`Durchschnittlicher ${m.label} pro Monat, letzte 12 Monate`} />
        ) : (
          <p className="muted">In den letzten 12 Monaten gibt es keine Werte für {m.label}.</p>
        )}
        <p className="muted small">Die Kennzahl wählst du oben beim Verlauf.</p>
      </div>
    </section>
  )
}

function OpponentRecord({ games, nameOf }: { games: Game[]; nameOf: Map<string, string> }) {
  const byOpp = new Map<string, Game[]>()
  for (const g of games) byOpp.set(g.opponentId, [...(byOpp.get(g.opponentId) ?? []), g])
  const rows = [...byOpp.entries()]
    .map(([id, list]) => ({
      id,
      name: nameOf.get(id) ?? 'Unbekannt',
      count: list.length,
      wins: list.filter((g) => outcome(g) === 'win').length,
      losses: list.filter((g) => outcome(g) === 'loss').length,
      legsFor: sum(list.map((g) => g.legsWon)),
      legsAgainst: sum(list.map((g) => g.legsLost)),
      avg: metricMean(list, 'average'),
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'de'))

  return (
    <section className="stack">
      <h2 className="section-title">Bilanz gegen Gegner</h2>
      {rows.length === 0 ? (
        <div className="card">
          <p className="muted">Noch keine Spiele eingetragen.</p>
        </div>
      ) : (
        <div className="card table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Gegner</th>
                <th className="num">Spiele</th>
                <th className="num">S – N</th>
                <th className="num">Legs</th>
                <th className="num">Ø Average</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>{r.name}</td>
                  <td className="num">{r.count}</td>
                  <td className="num">
                    {r.wins} – {r.losses}
                  </td>
                  <td className="num">
                    {r.legsFor}:{r.legsAgainst}
                  </td>
                  <td className="num">{opt(r.avg, fmtAvg)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted small table-note">Über alle eingetragenen Spiele.</p>
        </div>
      )}
    </section>
  )
}
