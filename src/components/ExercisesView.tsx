import { type FormEvent, useEffect, useRef, useState } from 'react'
import { createCsv } from '../backup/csv'
import { shareFile } from '../backup/shareFile'
import { formatDay } from '../date'
import { getAll, renameExercise } from '../db/db'
import { capitalize, describeEntry, fmt } from '../describeEntry'
import { useLive } from '../hooks/useLive'
import { toExerciseKey, toExerciseName } from '../parser/parseLine'
import { type Best, type ExerciseHistory, groupExercises, totalReps, weeklyReps } from '../stats/exercises'
import { TrendChart } from './TrendChart'

const HISTORY = 20

type Message = { kind: 'success' | 'failure'; text: string }

export function ExercisesView({ today }: { today: string }) {
  // Előre betöltve, hogy koppintáskor a megosztás menü azonnal nyílhasson.
  const { data: entries, failed } = useLive('all', () => getAll())
  const [openKey, setOpenKey] = useState<string | null>(null)
  const [message, setMessage] = useState<Message | null>(null)

  if (failed) return <p className="failure">A bejegyzéseket most nem sikerült beolvasni.</p>
  if (!entries) return null
  const exercises = groupExercises(entries)
  const open = exercises.find((e) => e.key === openKey)

  const show = (key: string | null) => {
    setOpenKey(key)
    setMessage(null)
    window.scrollTo(0, 0)
  }

  const exportCsv = async () => {
    try {
      const { name, csv } = createCsv(entries)
      const result = await shareFile(name, csv, 'text/csv')
      setMessage(
        result === 'cancelled'
          ? { kind: 'failure', text: 'Az exportot megszakítottad, nem készült fájl.' }
          : { kind: 'success', text: '✓ A CSV-fájl elkészült.' },
      )
    } catch (error) {
      console.error('Sikertelen CSV-export:', error)
      setMessage({ kind: 'failure', text: 'Nem sikerült a CSV-export, próbáld újra.' })
    }
  }

  if (open) {
    return (
      <>
        <button type="button" className="secondary-button back-button" onClick={() => show(null)}>
          ‹ Összes gyakorlat
        </button>
        {message && <p className={message.kind}>{message.text}</p>}
        <Details
          key={open.key}
          exercise={open}
          others={exercises.filter((e) => e !== open)}
          today={today}
          onRenamed={(key, text) => {
            show(key)
            setMessage({ kind: 'success', text })
          }}
        />
      </>
    )
  }
  return (
    <>
      <h2 className="page-title">Gyakorlatok</h2>
      {exercises.length === 0 && <p className="muted">Még nincs edzés a naplóban.</p>}
      <ul className="entry-list exercise-list" aria-label="Gyakorlatok">
        {exercises.map(({ key, name, workouts }) => (
          <li key={key}>
            <button type="button" onClick={() => show(key)}>
              <span>
                <strong>{name}</strong>
                <br />
                <span className="muted">
                  {workouts.length} bejegyzés, legutóbb: {formatDay(workouts[0]!.date)}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <section className="card backup" aria-label="CSV">
        <h2>Elemzés számítógépen</h2>
        <button type="button" className="secondary-button" onClick={exportCsv} disabled={!entries.length}>
          CSV export
        </button>
        <p className="note">
          Az egész napló egy táblázatban, például Pythonhoz: <code>pandas.read_csv</code>. Biztonsági mentésnek nem jó,
          mert nem tölthető vissza.
        </p>
        {message && <p className={message.kind}>{message.text}</p>}
      </section>
    </>
  )
}

const describeBest = ({ reps, addedKg }: Best) => `${reps} ismétlés${addedKg ? `, +${fmt(addedKg)} kg` : ''}`

type DetailsProps = {
  exercise: ExerciseHistory
  others: ExerciseHistory[]
  today: string
  onRenamed: (key: string, message: string) => void
}

function Details({ exercise, others, today, onRenamed }: DetailsProps) {
  const { name, workouts, mostReps, heaviest, bestDay } = exercise
  const [all, setAll] = useState(false)
  const records = [
    ['Legtöbb ismétlés egy szettben', describeBest(mostReps), mostReps.date],
    ...(heaviest ? [['Legnehezebb szett', describeBest(heaviest), heaviest.date]] : []),
    ['Legtöbb ismétlés egy nap', `${bestDay.reps} ismétlés`, bestDay.date],
  ] as [string, string, string][]
  const shown = all ? workouts : workouts.slice(0, HISTORY)

  return (
    <>
      <h2 className="page-title">{name}</h2>
      <section className="card spaced" aria-label="Egyéni csúcsok">
        <h3>Egyéni csúcsok</h3>
        {records.map(([label, value, date]) => (
          <div key={label} className="stat">
            <p>
              {label}: <strong>{value}</strong>
            </p>
            <p className="muted">{formatDay(date)}</p>
          </div>
        ))}
      </section>
      <TrendChart name="Heti összes ismétlés" unit="ismétlés" digits={0} kind="bar" points={weeklyReps(workouts, today)} />
      <section className="card" aria-label="Előzmények">
        <h3>Előzmények</h3>
        {shown.map((workout) => (
          <div key={workout.id} className="stat">
            <p>{describeEntry(workout).detail}</p>
            <p className="muted">
              {formatDay(workout.date)}, összesen {totalReps(workout.sets)} ismétlés
            </p>
          </div>
        ))}
        {!all && workouts.length > HISTORY && (
          <button type="button" className="secondary-button spaced" onClick={() => setAll(true)}>
            Mind a {workouts.length} megjelenítése
          </button>
        )}
      </section>
      <Rename exercise={exercise} others={others} onRenamed={onRenamed} />
    </>
  )
}

function Rename({ exercise, others, onRenamed }: Omit<DetailsProps, 'today'>) {
  const [text, setText] = useState(exercise.name)
  const [confirming, setConfirming] = useState(false)
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const questionRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (confirming) questionRef.current?.scrollIntoView?.({ block: 'nearest' })
  }, [confirming])

  const typed = toExerciseName(text)
  // Meglévő gyakorlatnál annak az írásmódja marad.
  const target = typed && others.find((e) => e.key === toExerciseKey(typed))
  const name = target ? target.name : typed
  const count = exercise.workouts.length

  const choose = (event: FormEvent) => {
    event.preventDefault()
    if (name && name !== exercise.name) setConfirming(true)
  }

  const confirm = async () => {
    if (!name || busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setFailure('')
    try {
      await renameExercise(exercise.key, name)
      onRenamed(toExerciseKey(name), target ? `✓ Összevonva: ${name}` : `✓ Átnevezve: ${name}`)
    } catch (error) {
      console.error('Sikertelen átnevezés:', error)
      setFailure('Nem sikerült, semmi sem változott. Próbáld újra.')
    }
    busyRef.current = false
    setBusy(false)
  }

  const change = (value: string) => {
    setText(value)
    setConfirming(false)
  }

  return (
    <form className="line-form card" onSubmit={choose} aria-label="Gyakorlat neve">
      <label htmlFor="exercise-name">Átnevezés vagy összevonás</label>
      <input
        id="exercise-name"
        type="text"
        value={text}
        onChange={(event) => change(event.target.value)}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
      />
      {others.length > 0 && (
        <>
          <label htmlFor="exercise-target">Vagy vond össze ezzel:</label>
          <select id="exercise-target" value={target ? target.key : ''} onChange={(event) =>
            change(others.find((e) => e.key === event.target.value)?.name ?? exercise.name)
          }>
            <option value="">Válassz gyakorlatot</option>
            {[...others].sort((a, b) => a.name.localeCompare(b.name, 'hu')).map(({ key, name: other }) => (
              <option key={key} value={key}>{other}</option>
            ))}
          </select>
        </>
      )}
      {!name && <p className="hint form-note">A névben csak betű, szóköz és kötőjel lehet, például: {capitalize('széles húzódzkodás')}</p>}
      {confirming && name ? (
        <div ref={questionRef} className="confirm" role="group" aria-label="Megerősítés">
          <p className="hint">
            {target
              ? `A(z) „${exercise.name}” ${count} bejegyzése átkerül ehhez: „${name}” (${target.workouts.length} bejegyzés). Utána a kettő nem választható szét, csak a pillanatképpel.`
              : `${count} bejegyzés neve erre változik: „${name}”.`}{' '}
            Előtte pillanatkép készül, az Export oldalon visszaállítható.
          </p>
          <div className="button-row">
            <button type="button" className="primary-button" onClick={confirm} disabled={busy}>
              {target ? 'Igen, összevonom' : 'Igen, átnevezem'}
            </button>
            <button type="button" className="secondary-button" onClick={() => change(exercise.name)} disabled={busy}>
              Mégse
            </button>
          </div>
        </div>
      ) : (
        <button type="submit" className="secondary-button" disabled={!name || name === exercise.name}>
          Tovább
        </button>
      )}
      {failure && <p className="failure">{failure}</p>}
    </form>
  )
}
