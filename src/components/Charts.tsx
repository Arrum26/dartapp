import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { niceTicks } from '../lib/stats'

/*
 * Schlanke SVG-Diagramme ohne Zusatzbibliothek.
 * Eine Datenreihe pro Diagramm, daher keine Legende; der Titel darüber sagt, was gezeigt wird.
 */

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, width] as const
}

const dayTick = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit' })
const monthTick = new Intl.DateTimeFormat('de-DE', { month: 'short', year: '2-digit' })
const fullDate = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })

/* ---------- Linie: Verlauf über die Zeit ---------- */

export interface LinePoint {
  /** Zeitstempel */
  t: number
  v: number
  /** Zusatz für den Tooltip, z. B. Gegnername */
  detail?: string
}

interface LineChartProps {
  points: LinePoint[]
  format: (v: number) => string
  /** Gestrichelte Bezugslinie, z. B. der Durchschnitt */
  reference?: { value: number; label: string }
  ariaLabel: string
  height?: number
}

export function LineChart({ points, format, reference, ariaLabel, height = 240 }: LineChartProps) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const data = [...points].sort((a, b) => a.t - b.t)

  const m = { top: 16, right: 48, bottom: 28, left: 44 }
  const w = Math.max(0, width - m.left - m.right)
  const h = height - m.top - m.bottom

  const values = data.map((p) => p.v)
  if (reference) values.push(reference.value)
  const ticks = niceTicks(Math.min(...values), Math.max(...values), 4)
  const yMin = ticks[0]
  const yMax = ticks[ticks.length - 1]
  const y = (v: number) => m.top + h - ((v - yMin) / (yMax - yMin || 1)) * h

  const tMin = data[0]?.t ?? 0
  const tMax = data[data.length - 1]?.t ?? 0
  const x = (t: number) => (tMax === tMin ? m.left + w / 2 : m.left + ((t - tMin) / (tMax - tMin)) * w)

  const spanDays = (tMax - tMin) / 86400000
  const tickFormat = spanDays > 200 ? monthTick : dayTick
  const xTickCount = width < 420 ? 3 : 5
  const xTicks =
    tMax === tMin ? [tMin] : Array.from({ length: xTickCount }, (_, i) => tMin + ((tMax - tMin) * i) / (xTickCount - 1))

  const path = data.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join('')
  const showDots = data.length <= 40
  const last = data[data.length - 1]

  function nearest(clientX: number, rect: DOMRect) {
    const px = clientX - rect.left
    let best = 0
    let bestDist = Infinity
    data.forEach((p, i) => {
      const d = Math.abs(x(p.t) - px)
      if (d < bestDist) {
        best = i
        bestDist = d
      }
    })
    return best
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'ArrowRight') setHover((h) => Math.min(data.length - 1, (h ?? -1) + 1))
    else if (e.key === 'ArrowLeft') setHover((h) => Math.max(0, (h ?? data.length) - 1))
    else if (e.key === 'Escape') setHover(null)
    else return
    e.preventDefault()
  }

  const hp = hover !== null ? data[hover] : null

  return (
    <div ref={ref} className="chart" style={{ height }}>
      {width > 0 && data.length > 0 && (
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={ariaLabel}
          tabIndex={0}
          onKeyDown={onKey}
          onBlur={() => setHover(null)}
          onPointerMove={(e: PointerEvent<SVGSVGElement>) => setHover(nearest(e.clientX, e.currentTarget.getBoundingClientRect()))}
          onPointerLeave={() => setHover(null)}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line className="chart-grid" x1={m.left} x2={m.left + w} y1={y(t)} y2={y(t)} />
              <text className="chart-tick" x={m.left - 8} y={y(t)} dy="0.32em" textAnchor="end">
                {format(t)}
              </text>
            </g>
          ))}
          {xTicks.map((t, i) => (
            <text
              key={i}
              className="chart-tick"
              x={x(t)}
              y={height - 8}
              textAnchor={xTicks.length === 1 ? 'middle' : i === 0 ? 'start' : i === xTicks.length - 1 ? 'end' : 'middle'}
            >
              {tickFormat.format(new Date(t))}
            </text>
          ))}
          {reference && (
            <g>
              <line className="chart-ref" x1={m.left} x2={m.left + w} y1={y(reference.value)} y2={y(reference.value)} />
              <text className="chart-ref-label" x={m.left + w + 4} y={y(reference.value)} dy="0.32em">
                {reference.label}
              </text>
            </g>
          )}
          {hp && <line className="chart-cross" x1={x(hp.t)} x2={x(hp.t)} y1={m.top} y2={m.top + h} />}
          <path className="chart-line" d={path} />
          {showDots &&
            data.map((p, i) => <circle key={i} className="chart-dot" cx={x(p.t)} cy={y(p.v)} r={4} />)}
          {hp && <circle className="chart-dot chart-dot-active" cx={x(hp.t)} cy={y(hp.v)} r={5.5} />}
          {last && !reference && (
            <text className="chart-end-label" x={x(last.t) + 8} y={y(last.v)} dy="0.32em">
              {format(last.v)}
            </text>
          )}
        </svg>
      )}
      {hp && (
        <div
          className="chart-tooltip"
          style={{
            left: Math.min(Math.max(x(hp.t), 70), width - 70),
            top: Math.max(y(hp.v) - 12, 0),
          }}
        >
          <div className="muted small">{fullDate.format(new Date(hp.t))}</div>
          <strong>{format(hp.v)}</strong>
          {hp.detail && <div className="muted small">{hp.detail}</div>}
        </div>
      )}
    </div>
  )
}

/* ---------- Säulen: ein Wert pro Monat ---------- */

export interface Bar {
  key: string
  label: string
  value: number | null
  /** hervorgehoben = ausgewählter Monat */
  highlight?: boolean
  detail?: string
  /** langer Name für Tooltip/Screenreader */
  title?: string
}

interface BarChartProps {
  bars: Bar[]
  format: (v: number) => string
  ariaLabel: string
  height?: number
}

export function BarChart({ bars, format, ariaLabel, height = 220 }: BarChartProps) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)

  const m = { top: 22, right: 8, bottom: 26, left: 44 }
  const w = Math.max(0, width - m.left - m.right)
  const h = height - m.top - m.bottom
  const vals = bars.map((b) => b.value).filter((v): v is number => v !== null)
  const ticks = niceTicks(Math.min(0, ...vals), Math.max(0, ...vals, 1), 4)
  const yMin = ticks[0]
  const yMax = ticks[ticks.length - 1]
  const y = (v: number) => m.top + h - ((v - yMin) / (yMax - yMin || 1)) * h
  const band = bars.length ? w / bars.length : 0
  const barW = Math.min(24, band * 0.6)
  const showAllLabels = band >= 40
  const labelEvery = band >= 28 ? 1 : 2

  function barPath(cx: number, v: number): string {
    const y0 = y(0)
    const y1 = y(v)
    const left = cx - barW / 2
    const right = cx + barW / 2
    const r = Math.min(4, Math.abs(y1 - y0), barW / 2)
    if (v >= 0) {
      return `M${left},${y0}V${y1 + r}Q${left},${y1} ${left + r},${y1}H${right - r}Q${right},${y1} ${right},${y1 + r}V${y0}Z`
    }
    return `M${left},${y0}V${y1 - r}Q${left},${y1} ${left + r},${y1}H${right - r}Q${right},${y1} ${right},${y1 - r}V${y0}Z`
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'ArrowRight') setHover((i) => Math.min(bars.length - 1, (i ?? -1) + 1))
    else if (e.key === 'ArrowLeft') setHover((i) => Math.max(0, (i ?? bars.length) - 1))
    else if (e.key === 'Escape') setHover(null)
    else return
    e.preventDefault()
  }

  const hb = hover !== null ? bars[hover] : null

  return (
    <div ref={ref} className="chart" style={{ height }}>
      {width > 0 && (
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={ariaLabel}
          tabIndex={0}
          onKeyDown={onKey}
          onBlur={() => setHover(null)}
          onPointerLeave={() => setHover(null)}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line className={t === 0 ? 'chart-axis' : 'chart-grid'} x1={m.left} x2={m.left + w} y1={y(t)} y2={y(t)} />
              <text className="chart-tick" x={m.left - 8} y={y(t)} dy="0.32em" textAnchor="end">
                {format(t)}
              </text>
            </g>
          ))}
          {bars.map((b, i) => {
            const cx = m.left + band * i + band / 2
            const showLabel = b.value !== null && (showAllLabels || b.highlight || hover === i)
            return (
              <g key={b.key}>
                {/* großzügige, unsichtbare Trefferfläche */}
                <rect
                  x={m.left + band * i}
                  y={m.top}
                  width={band}
                  height={h}
                  fill="transparent"
                  onPointerEnter={() => setHover(i)}
                />
                {b.value !== null && (
                  <path
                    className={`chart-bar${b.highlight ? '' : ' chart-bar-dim'}${hover === i ? ' chart-bar-hover' : ''}`}
                    d={barPath(cx, b.value)}
                    pointerEvents="none"
                  />
                )}
                {showLabel && (
                  <text
                    className="chart-cap"
                    x={cx}
                    y={b.value! >= 0 ? y(b.value!) - 6 : y(b.value!) + 14}
                    textAnchor="middle"
                    pointerEvents="none"
                  >
                    {format(b.value!)}
                  </text>
                )}
                {i % labelEvery === 0 && (
                  <text
                    className={`chart-tick${b.highlight ? ' chart-tick-strong' : ''}`}
                    x={cx}
                    y={height - 8}
                    textAnchor="middle"
                  >
                    {b.label}
                  </text>
                )}
              </g>
            )
          })}
        </svg>
      )}
      {hb && (
        <div
          className="chart-tooltip"
          style={{
            left: Math.min(Math.max(m.left + band * hover! + band / 2, 70), width - 70),
            top: hb.value !== null ? Math.max(Math.min(y(hb.value), y(0)) - 16, 0) : m.top,
          }}
        >
          <div className="muted small">{hb.title ?? hb.label}</div>
          <strong>{hb.value !== null ? format(hb.value) : 'Keine Daten'}</strong>
          {hb.detail && <div className="muted small">{hb.detail}</div>}
        </div>
      )}
    </div>
  )
}
