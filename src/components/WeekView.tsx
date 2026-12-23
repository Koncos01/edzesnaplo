import { useState } from 'react'
import { addDays, formatDay, mondayOf } from '../date'
import { getRange } from '../db/db'
import { fmt } from '../describeEntry'
import { useLive } from '../hooks/useLive'
import type { WorkoutSet } from '../parser/parseLine'
import { TrendView } from './TrendView'
import { type Average, type ExerciseRow, compareWeeks } from '../stats/week'

const DAY_LETTERS = ['H', 'K', 'Sze', 'Cs', 'P', 'Szo', 'V']

export function WeekView({ today }: { today: string }) {
  const [view, setView] = useState<'compare' | 'trend'>('compare')
  return (
    <>
      <div className="segments" role="group" aria-label="Heti nézet fajtája">
        <button type="button" aria-pressed={view === 'compare'} onClick={() => setView('compare')}>
          Két hét
        </button>
        <button type="button" aria-pressed={view === 'trend'} onClick={() => setView('trend')}>
          12 hét grafikon
        </button>
      </div>
      {view === 'compare' ? <WeekComparisonView today={today} /> : <TrendView today={today} />}
    </>
  )
}

function WeekComparisonView({ today }: { today: string }) {
  const thisMonday = mondayOf(today)
  // null = mindig az aktuális hét, hétfőre virradóra is.
  const [selected, setSelected] = useState<string | null>(null)
  const monday = selected ?? thisMonday
  const goTo = (day: string) => setSelected(day >= thisMonday ? null : day)

  const { data: entries, failed } = useLive(monday, () => getRange(addDays(monday, -7), addDays(monday, 6)))
  const week = entries && compareWeeks(entries, monday, today)

  return (
    <>
      <div className="pager">
        <button type="button" className="secondary-button" aria-label="Előző hét" onClick={() => goTo(addDays(monday, -7))}>
          ‹
        </button>
        <div>
          <h2>{monday === thisMonday ? 'Ez a hét' : monday === addDays(thisMonday, -7) ? 'Múlt hét' : 'Heti nézet'}</h2>
          <p className="muted">
            {formatDay(monday)} –<br />
            {formatDay(addDays(monday, 6))}
          </p>
        </div>
        <button
          type="button"
          className="secondary-button"
          aria-label="Következő hét"
          disabled={monday === thisMonday}
          onClick={() => goTo(addDays(monday, 7))}
        >
          ›
        </button>
      </div>

      {failed && <p className="failure">A bejegyzéseket most nem sikerült beolvasni.</p>}
      {week && (
        <>
          {week.inProgress && (
            <section className="card in-progress" aria-label="Félkész hét">
              <p>
                <strong>Ez a hét még nem teljes.</strong> Az előző hétnek is csak ugyanezeket a napjait nézi:{' '}
                {week.comparedDays === 1 ? 'H' : `H–${DAY_LETTERS[week.comparedDays - 1]}`}. A mai kaja és
                lépésszám holnaptól számít az átlagba.
              </p>
            </section>
          )}

          <section className="card" aria-label="Heti átlagok">
            <h3>Napi átlagok</h3>
            <AverageRow name="Kalória" unit="kcal" digits={0} current={week.current.kcal} previous={week.previous.kcal} />
            <AverageRow name="Fehérje" unit="g" digits={0} current={week.current.protein} previous={week.previous.protein} />
            <AverageRow name="Testsúly" unit="kg" digits={1} current={week.current.bodyWeight} previous={week.previous.bodyWeight} />
            <AverageRow name="Lépésszám" unit="lépés" digits={0} current={week.current.steps} previous={week.previous.steps} />
            <p className="note">
              Csak a kitöltött napok számítanak. A fehérjénél az, ahol minden ételnél megadtad.
            </p>
          </section>

          {week.exercises.length === 0 && <p className="muted">Ezen és az előző héten nincs edzés.</p>}
          {week.exercises.map((row) => (
            <Exercise key={row.key} row={row} />
          ))}
        </>
      )}
    </>
  )
}

const round = (value: number, digits: number) => Number(value.toFixed(digits))

function difference(current: number, previous: number, unit: string): string {
  const diff = Number((current - previous).toFixed(3))
  if (diff === 0) return 'változatlan'
  return `${diff > 0 ? '+' : '−'}${fmt(Math.abs(diff))} ${unit}`
}

type AverageRowProps = { name: string; unit: string; digits: number; current: Average; previous: Average }

function AverageRow({ name, unit, digits, current, previous }: AverageRowProps) {
  const now = current.value === null ? null : round(current.value, digits)
  const before = previous.value === null ? null : round(previous.value, digits)
  return (
    <div className="stat">
      <p>
        {name}: <strong>{now === null ? '–' : `${fmt(now)} ${unit}`}</strong>
        <span className="muted"> {now === null ? 'nincs adat' : `${current.days} nap alapján`}</span>
      </p>
      <p className="muted">
        {before === null
          ? 'Előző hét: nincs adat'
          : `Előző hét: ${fmt(before)} ${unit}, ${previous.days} nap alapján`}
        {now !== null && before !== null && ` (${difference(now, before, unit)})`}
      </p>
    </div>
  )
}

const describeSet = ({ reps, addedKg }: WorkoutSet) =>
  addedKg ? `${reps} ismétlés, +${fmt(addedKg)} kg` : `${reps} ismétlés`

function Exercise({ row: { name, current, previous } }: { row: ExerciseRow }) {
  const heaviest = current?.heaviest ?? null
  const previousHeaviest = previous?.heaviest ?? null
  return (
    <section className="card" aria-label={name}>
      <h3>{name}</h3>
      <div className="stat">
        <p>
          Összesen: <strong>{current ? `${current.reps} ismétlés` : 'ezen a héten nem volt'}</strong>
        </p>
        <p className="muted">
          Előző hét: {previous ? `${previous.reps} ismétlés` : 'nem volt'}
          {current && previous && ` (${difference(current.reps, previous.reps, 'ismétlés')})`}
        </p>
      </div>
      <div className="stat">
        <p>
          Legtöbb ismétlés: <strong>{current ? describeSet(current.mostReps) : '–'}</strong>
        </p>
        {previous && <p className="muted">Előző hét: {describeSet(previous.mostReps)}</p>}
      </div>
      {(heaviest || previousHeaviest) && (
        <div className="stat">
          <p>
            Legnehezebb: <strong>{heaviest ? describeSet(heaviest) : '–'}</strong>
          </p>
          {previousHeaviest && <p className="muted">Előző hét: {describeSet(previousHeaviest)}</p>}
        </div>
      )}
    </section>
  )
}
