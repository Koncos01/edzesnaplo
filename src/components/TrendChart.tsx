import { useState } from 'react'
import { formatShortDay } from '../date'
import { fmt } from '../describeEntry'
import type { Average } from '../stats/week'

export type TrendPoint = { monday: string; inProgress: boolean; average: Average }

type Props = {
  name: string
  unit: string
  digits: number
  points: TrendPoint[]
  goal?: number
  /** Az oszlop 0-tól indul; a testsúly változása úgy nem látszana, ezért az vonal. */
  kind: 'bar' | 'line'
}

const WIDTH = 320
const HEIGHT = 150
const LEFT = 44
const TOP = 12
const BOTTOM = 126

/** Kerek beosztás, legfeljebb 4 vonallal. */
function scale(values: number[], fromZero: boolean) {
  const max = Math.max(...values)
  const min = fromZero ? 0 : Math.min(...values)
  const range = Math.max(max - min, fromZero ? max : 1) || 1
  const power = 10 ** Math.floor(Math.log10(range / 2))
  const step = [1, 2, 5, 10].map((n) => n * power).find((s) => range / s <= 3) ?? power * 10
  const low = Math.floor(min / step + 1e-9) * step
  const high = Math.max(Math.ceil(max / step - 1e-9) * step, low + step)
  const ticks = Array.from({ length: Math.round((high - low) / step) + 1 }, (_, i) => low + i * step)
  return { y: (value: number) => BOTTOM - ((value - low) / (high - low)) * (BOTTOM - TOP), ticks }
}

export function TrendChart({ name, unit, digits, points, goal, kind }: Props) {
  const [picked, setPicked] = useState<string | null>(null)
  const show = (value: number) => `${fmt(Number(value.toFixed(digits)))} ${unit}`
  const known = points.flatMap((p) => p.average.value ?? [])
  if (!known.length) {
    return (
      <section className="card" aria-label={`${name}, 12 hét`}>
        <h3>{name}</h3>
        <p className="muted">Az utolsó 12 hétben nincs adat.</p>
      </section>
    )
  }

  const { y, ticks } = scale(goal === undefined ? known : [...known, goal], kind === 'bar')
  const band = (WIDTH - LEFT) / points.length
  const x = (i: number) => LEFT + band * (i + 0.5)
  const selected = points.find((p) => p.monday === picked) ?? points.findLast((p) => p.average.value !== null)!
  const { value, days } = selected.average

  // A hiányzó hét megszakítja a vonalat.
  const segments: string[] = []
  points.forEach((p, i) => {
    if (p.average.value === null) return
    const joined = i > 0 && points[i - 1]!.average.value !== null
    const at = `${x(i)},${y(p.average.value)}`
    if (joined) segments[segments.length - 1] += ` L${at}`
    else segments.push(`M${at}`)
  })

  return (
    <section className="card" aria-label={`${name}, 12 hét`}>
      <h3>{name}</h3>
      <p className="chart-readout" aria-live="polite">
        <strong>{value === null ? 'nincs adat' : show(value)}</strong>{' '}
        <span className="muted">
          {formatShortDay(selected.monday).replace(/\.$/, '')}-i hét{value !== null && `, ${days} nap`}
          {selected.inProgress && ', még tart'}
        </span>
      </p>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="chart" role="img" aria-label={`${name}, hetente: ${points.map((p) => `${formatShortDay(p.monday)} ${p.average.value === null ? 'nincs adat' : show(p.average.value)}`).join('; ')}`}>
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={LEFT} x2={WIDTH} y1={y(tick)} y2={y(tick)} className="chart-grid" />
            <text x={LEFT - 6} y={y(tick) + 4} textAnchor="end">{fmt(tick)}</text>
          </g>
        ))}
        {points.map((p, i) => {
          if (kind !== 'bar' || p.average.value === null) return null
          const top = y(p.average.value)
          const w = Math.min(band - 6, 24)
          const left = x(i) - w / 2
          const r = Math.min(4, BOTTOM - top)
          return (
            <path
              key={p.monday}
              className={`chart-bar${p === selected ? ' selected' : ''}${p.inProgress ? ' partial' : ''}`}
              d={`M${left},${BOTTOM} V${top + r} Q${left},${top} ${left + r},${top} H${left + w - r} Q${left + w},${top} ${left + w},${top + r} V${BOTTOM} Z`}
            />
          )
        })}
        {goal !== undefined && (
          <>
            <line x1={LEFT} x2={WIDTH} y1={y(goal)} y2={y(goal)} className="chart-goal" />
            <text x={WIDTH} y={y(goal) - 4} textAnchor="end" className="chart-goal-label">cél: {fmt(goal)}</text>
          </>
        )}
        {kind === 'line' && segments.map((d) => <path key={d} d={d} className="chart-line" />)}
        {kind === 'line' &&
          points.map((p, i) =>
            p.average.value === null ? null : (
              <circle
                key={p.monday}
                cx={x(i)}
                cy={y(p.average.value)}
                r={p === selected ? 6 : 4}
                className={`chart-dot${p.inProgress ? ' partial' : ''}`}
              />
            ),
          )}
        {[0, 4, 8, 11].map((i) => (
          <text key={i} x={i === 11 ? WIDTH : x(i)} y={HEIGHT - 6} textAnchor={i === 11 ? 'end' : 'middle'}>
            {formatShortDay(points[i]!.monday)}
          </text>
        ))}
        {/* A teljes sáv koppintható, nem csak a vékony oszlop vagy pont. */}
        {points.map((p, i) => (
          <rect
            key={p.monday}
            x={LEFT + band * i}
            y={0}
            width={band}
            height={HEIGHT}
            fill="transparent"
            onClick={() => setPicked(p.monday)}
            onPointerEnter={(event) => event.pointerType === 'mouse' && setPicked(p.monday)}
          />
        ))}
      </svg>
    </section>
  )
}
