import { type FormEvent, useEffect, useRef, useState } from 'react'
import { isValidDate } from '../date'
import { type Entry, deleteEntry, getDay, updateEntry } from '../db/db'
import type { FoodIndex } from '../foods/foodIndex'
import { useLive } from '../hooks/useLive'
import { type ParseResult, parseLine } from '../parser/parseLine'
import { LineInput, ParsePreview, StepsNotice } from './EntryLine'
import { FoodForm } from './FoodForm'
import { FoodHelp, toFoodLine } from './FoodHelp'

type Props = {
  entry: Entry
  today: string
  foods: FoodIndex
  onSaved: (entry: Entry) => void
  onDeleted: (entry: Entry) => void
  onCancel: () => void
}

/** Külön képernyő, hogy a mező és a Mentés gomb a billentyűzet fölött, felül legyen. */
export function EditEntry({ entry, today, foods, onSaved, onDeleted, onCancel }: Props) {
  const [text, setText] = useState(entry.raw)
  const [date, setDate] = useState(entry.date)
  const [adding, setAdding] = useState<{ name: string; amount: string } | null>(null)
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  // Ha a sor nem változott, a mentett értékek maradnak: az étel azóta módosulhatott.
  const result: ParseResult = text.trim() === entry.raw ? { ok: true, entry } : parseLine(text, foods.match)
  const problem = result.ok ? undefined : result.food
  const { data: sameDay } = useLive(date, () => getDay(date))
  const otherSteps = sameDay?.find((e) => e.type === 'steps' && e.id !== entry.id)
  const dateError = !isValidDate(date)
    ? 'Válassz érvényes dátumot.'
    : date > today && date !== entry.date
      ? 'Jövőbeli napra nem lehet rögzíteni.'
      : ''

  const run = async (work: () => Promise<void>, message: string) => {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setFailure('')
    try {
      await work()
    } catch (error) {
      console.error(message, error)
      setFailure(message)
      setBusy(false)
      busyRef.current = false
    }
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!result.ok || dateError) return
    void run(
      async () => onSaved(await updateEntry(entry, text, result.entry, date)),
      'Nem sikerült menteni. A módosításod itt maradt, próbáld újra.',
    )
  }

  const remove = () =>
    run(async () => {
      await deleteEntry(entry.id)
      onDeleted(entry)
    }, 'Nem sikerült törölni, próbáld újra.')

  if (adding) {
    return (
      <FoodForm
        initialName={adding.name}
        foods={foods}
        onCancel={() => setAdding(null)}
        onSaved={(food) => {
          setAdding(null)
          setText(toFoodLine(food, adding.amount))
        }}
      />
    )
  }
  return (
    <form className="line-form" onSubmit={submit}>
      <label htmlFor="edit-entry">Bejegyzés szerkesztése</label>
      <LineInput id="edit-entry" value={text} onChange={setText} />
      <div className="button-row">
        <button type="submit" className="primary-button" disabled={!result.ok || !!dateError || busy}>
          Mentés
        </button>
        <button type="button" className="secondary-button" onClick={onCancel} disabled={busy}>
          Mégse
        </button>
      </div>
      <div id="edit-entry-preview" className="preview" aria-live="polite">
        {failure && <p className="failure">{failure}</p>}
        <ParsePreview result={result} />
        {result.ok && result.entry.type === 'steps' && (
          <StepsNotice current={otherSteps?.type === 'steps' ? otherSteps.count : undefined} />
        )}
      </div>
      {problem && (
        <FoodHelp problem={problem} onChoose={setText} onAdd={(name, amount) => setAdding({ name, amount })} />
      )}
      <label htmlFor="edit-date">Dátum</label>
      <input
        id="edit-date"
        type="date"
        value={date}
        max={today}
        onChange={(event) => setDate(event.target.value)}
      />
      {dateError && <span className="hint">{dateError}</span>}
      <button type="button" className="danger-button" onClick={remove} disabled={busy}>
        Törlés
      </button>
    </form>
  )
}
