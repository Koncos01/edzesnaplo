import { formatShortDay } from '../date'
import { type Goals, getGoals, getRange } from '../db/db'
import { fmt } from '../describeEntry'
import { useLive } from '../hooks/useLive'
import { trendStart, weeklyTrend } from '../stats/trend'
import type { Average } from '../stats/week'
import { TrendChart } from './TrendChart'

const MEASURES = [
  { key: 'bodyWeight', name: 'Testsúly', unit: 'kg', digits: 1, kind: 'line' },
  { key: 'kcal', name: 'Kalória', unit: 'kcal', digits: 0, kind: 'bar', goal: 'kcal' },
  { key: 'protein', name: 'Fehérje', unit: 'g', digits: 0, kind: 'bar', goal: 'protein' },
  { key: 'steps', name: 'Lépésszám', unit: 'lépés', digits: 0, kind: 'bar' },
] as const

const cell = ({ value }: Average, digits: number) => (value === null ? '–' : fmt(Number(value.toFixed(digits))))

export function TrendView({ today }: { today: string }) {
  const { data: entries, failed } = useLive(`trend-${today}`, () => getRange(trendStart(today), today))
  const { data: goals } = useLive<Goals>('goals', () => getGoals())
  if (failed) return <p className="failure">A bejegyzéseket most nem sikerült beolvasni.</p>
  if (!entries || !goals) return null
  const weeks = weeklyTrend(entries, today)

  return (
    <>
      <p className="muted form-note chart-help">
        Napi átlagok hetente, az utolsó 12 hétből. Koppints egy hétre a pontos értékért. Ahol nincs adat, ott üres a hely.
      </p>
      {MEASURES.map(({ key, ...measure }) => (
        <TrendChart
          key={key}
          {...measure}
          goal={'goal' in measure ? goals[measure.goal] : undefined}
          points={weeks.map((week) => ({ monday: week.monday, inProgress: week.inProgress, average: week[key] }))}
        />
      ))}
      <details className="card">
        <summary>Számok táblázatban</summary>
        <table>
          <thead>
            <tr>
              <th>Hét</th>
              <th>kg</th>
              <th>kcal</th>
              <th>fehérje</th>
              <th>lépés</th>
            </tr>
          </thead>
          <tbody>
            {[...weeks].reverse().map((week) => (
              <tr key={week.monday}>
                <th scope="row">{formatShortDay(week.monday)}</th>
                {MEASURES.map(({ key, digits }) => (
                  <td key={key}>{cell(week[key], digits)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  )
}
