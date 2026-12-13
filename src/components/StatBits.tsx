import { RANGE_PRESETS, monthLabel, shiftMonth, type DateRange } from '../lib/dates'

/* ---------- Kennzahl-Kachel ---------- */

interface TileProps {
  label: string
  value: string
  sub?: string
}

export function Tile({ label, value, sub }: TileProps) {
  return (
    <div className="tile">
      <div className="tile-label">{label}</div>
      <div className="tile-value">{value}</div>
      {sub && <div className="muted small">{sub}</div>}
    </div>
  )
}

/* ---------- Veränderung zum Vormonat ---------- */

interface DeltaProps {
  current: number | null
  previous: number | null
  format: (v: number) => string
  /** z. B. beim besten Leg sind weniger Darts besser */
  lowerIsBetter?: boolean
}

export function Delta({ current, previous, format, lowerIsBetter }: DeltaProps) {
  if (current === null || previous === null) return <span className="delta delta-none">–</span>
  const diff = current - previous
  if (Math.abs(diff) < 1e-9) return <span className="delta delta-none">± 0</span>
  const better = lowerIsBetter ? diff < 0 : diff > 0
  return (
    <span className={`delta ${better ? 'delta-good' : 'delta-bad'}`}>
      <span aria-hidden="true">{diff > 0 ? '▲' : '▼'}</span> {diff > 0 ? '+' : '−'}
      {format(Math.abs(diff))}
      <span className="sr-only">{better ? ' (besser)' : ' (schlechter)'}</span>
    </span>
  )
}

/* ---------- Zeitraum-Auswahl ---------- */

export function RangePicker({ value, onChange }: { value: DateRange; onChange: (r: DateRange) => void }) {
  return (
    <div className="filter-row">
      <label className="field field-inline">
        <span className="field-label">Zeitraum</span>
        <select
          className="input select"
          value={value.preset}
          onChange={(e) => onChange({ ...value, preset: e.target.value as DateRange['preset'] })}
        >
          {RANGE_PRESETS.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
      </label>
      {value.preset === 'custom' && (
        <>
          <label className="field field-inline">
            <span className="field-label">von</span>
            <input
              className="input"
              type="date"
              value={value.from}
              onChange={(e) => onChange({ ...value, from: e.target.value })}
            />
          </label>
          <label className="field field-inline">
            <span className="field-label">bis</span>
            <input
              className="input"
              type="date"
              value={value.to}
              onChange={(e) => onChange({ ...value, to: e.target.value })}
            />
          </label>
        </>
      )}
    </div>
  )
}

/* ---------- Monatsauswahl ---------- */

export function MonthPicker({ value, onChange, max }: { value: string; onChange: (m: string) => void; max: string }) {
  return (
    <div className="month-picker">
      <button
        type="button"
        className="icon-btn"
        aria-label="Vorheriger Monat"
        onClick={() => onChange(shiftMonth(value, -1))}
      >
        ‹
      </button>
      <span className="month-label">{monthLabel(value)}</span>
      <button
        type="button"
        className="icon-btn"
        aria-label="Nächster Monat"
        disabled={value >= max}
        onClick={() => onChange(shiftMonth(value, 1))}
      >
        ›
      </button>
    </div>
  )
}
