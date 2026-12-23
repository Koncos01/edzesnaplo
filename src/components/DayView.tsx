import { useEffect, useState } from 'react'
import { addDays, formatDay } from '../date'
import { type Entry, type Goals, getDay, getGoals, getRecentLines, restoreEntry, saveEntry } from '../db/db'
import { describeEntry, fmt } from '../describeEntry'
import { useFoods } from '../hooks/useFoods'
import { useLive } from '../hooks/useLive'
import { type FoodTotals, sumFood } from '../stats/day'
import { EditEntry } from './EditEntry'
import { EntryText } from './EntryLine'
import { QuickEntry } from './QuickEntry'

const UNDO_MS = 10_000

export function DayView({ today }: { today: string }) {
  // null = a mai nap, éjfél után is mindig az aktuális.
  const [selected, setSelected] = useState<string | null>(null)
  const [editing, setEditing] = useState<Entry | null>(null)
  const [deleted, setDeleted] = useState<Entry | null>(null)
  const [undoFailed, setUndoFailed] = useState(false)

  const foods = useFoods()
  const { data: goals = {} } = useLive<Goals>('goals', () => getGoals())
  const { data: recentLines } = useLive('recent-lines', () => getRecentLines())
  const date = selected ?? today
  const isToday = date === today
  const goTo = (day: string) => setSelected(day >= today ? null : day)
  const { data: entries, failed } = useLive(date, () => getDay(date))

  const steps = entries?.find((e) => e.type === 'steps')?.count

  useEffect(() => {
    if (!deleted || undoFailed) return
    const timer = setTimeout(() => setDeleted(null), UNDO_MS)
    return () => clearTimeout(timer)
  }, [deleted, undoFailed])

  const undo = async () => {
    if (!deleted) return
    try {
      await restoreEntry(deleted)
      goTo(deleted.date)
      setDeleted(null)
    } catch (error) {
      console.error('Sikertelen visszaállítás:', error)
      setUndoFailed(true)
    }
  }

  return (
    <>
      {editing && (
        <EditEntry
          key={editing.id}
          entry={editing}
          today={today}
          foods={foods}
          onCancel={() => setEditing(null)}
          onSaved={(entry) => {
            setEditing(null)
            goTo(entry.date)
          }}
          onDeleted={(entry) => {
            setEditing(null)
            setUndoFailed(false)
            setDeleted(entry)
          }}
        />
      )}

      {/* Csak elrejtjük, így szerkesztés közben sem vész el a félbehagyott sor. */}
      <div hidden={!!editing}>
        <QuickEntry
          foods={foods}
          recentLines={recentLines}
          currentSteps={steps}
          pastDate={isToday ? undefined : date}
          save={(raw, parsed) => saveEntry(raw, parsed, { date: selected ?? undefined })}
        />

        <div className="pager">
          <button type="button" className="secondary-button" aria-label="Előző nap" onClick={() => goTo(addDays(date, -1))}>
            ‹
          </button>
          <div>
            <h2>{isToday ? 'Ma' : date === addDays(today, -1) ? 'Tegnap' : 'Napi nézet'}</h2>
            <p className="muted">{formatDay(date)}</p>
          </div>
          <button
            type="button"
            className="secondary-button"
            aria-label="Következő nap"
            disabled={isToday}
            onClick={() => goTo(addDays(date, 1))}
          >
            ›
          </button>
        </div>

        {failed && <p className="failure">A bejegyzéseket most nem sikerült beolvasni.</p>}
        {entries && (
          <>
            <Totals totals={sumFood(entries)} steps={steps} goals={goals} />
            {entries.length === 0 && <p className="muted">Ezen a napon még nincs bejegyzés.</p>}
            <ul className="entry-list" aria-label="Bejegyzések">
              {entries.map((entry) => (
                <li key={entry.id}>
                  <button type="button" onClick={() => setEditing(entry)}>
                    <EntryText entry={entry} />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}

        {deleted && (
          <div className="undo-bar" role="status">
            <p>
              {undoFailed ? 'Nem sikerült visszaállítani, próbáld újra.' : `Törölve: ${describeEntry(deleted).title}`}
            </p>
            <button type="button" className="secondary-button" onClick={undo}>
              Visszavonás
            </button>
          </div>
        )}
      </div>
    </>
  )
}

function GoalBar({ name, unit, value, goal }: { name: string; unit: string; value: number; goal: number }) {
  const left = Number((goal - value).toFixed(1))
  return (
    <div className="goal">
      <p>
        {name}: cél {fmt(goal)} {unit}
        <span className="muted">
          {left > 0 ? `, még ${fmt(left)} ${unit}` : left < 0 ? `, ${fmt(-left)} ${unit} a cél fölött` : ', megvan'}
        </span>
      </p>
      <div className="meter" aria-hidden="true">
        <div style={{ width: `${Math.min(100, (value / goal) * 100)}%` }} />
      </div>
    </div>
  )
}

function Totals({ totals, steps, goals }: { totals: FoodTotals | null; steps: number | undefined; goals: Goals }) {
  const walked = steps !== undefined && (
    <p className="day-steps">
      Lépésszám: <strong>{fmt(steps)}</strong>
    </p>
  )
  if (!totals) {
    return (
      <section className="card" aria-label="Napi összeg">
        <p className="muted">Nincs rögzített étel.</p>
        {walked}
      </section>
    )
  }
  const macros = [
    ['Fehérje', totals.protein],
    ['Szénhidrát', totals.carbs],
    ['Zsír', totals.fat],
  ] as const
  const incomplete = macros.filter(([, m]) => m.grams !== null && m.missing > 0)
  return (
    <section className="card" aria-label="Napi összeg">
      <dl className="totals">
        <div>
          <dt>kcal</dt>
          <dd>{fmt(totals.kcal)}</dd>
        </div>
        {macros.map(([name, { grams }]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{grams === null ? '–' : `${fmt(grams)} g`}</dd>
          </div>
        ))}
      </dl>
      {goals.kcal !== undefined && <GoalBar name="Kalória" unit="kcal" value={totals.kcal} goal={goals.kcal} />}
      {goals.protein !== undefined && totals.protein.grams !== null && (
        <GoalBar name="Fehérje" unit="g" value={totals.protein.grams} goal={goals.protein} />
      )}
      {incomplete.length > 0 && (
        <p className="note">
          Nem teljes:{' '}
          {incomplete.map(([name, m]) => `${name.toLowerCase()} (${m.missing} ételnél hiányzik)`).join(', ')}
        </p>
      )}
      {walked}
    </section>
  )
}
