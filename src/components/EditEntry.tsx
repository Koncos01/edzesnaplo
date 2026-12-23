import { type FormEvent, useEffect, useRef, useState } from 'react'
import { isValidDate } from '../date'
import { type Entry, deleteEntry, updateEntry } from '../db/db'
import { parseLine } from '../parser/parseLine'
import { LineInput, ParsePreview } from './EntryLine'

type Props = {
  entry: Entry
  today: string
  onSaved: (entry: Entry) => void
  onDeleted: (entry: Entry) => void
  onCancel: () => void
}

/** Külön képernyő, hogy a mező és a Mentés gomb a billentyűzet fölött, felül legyen. */
export function EditEntry({ entry, today, onSaved, onDeleted, onCancel }: Props) {
  const [text, setText] = useState(entry.raw)
  const [date, setDate] = useState(entry.date)
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  const result = parseLine(text)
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
      </div>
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
