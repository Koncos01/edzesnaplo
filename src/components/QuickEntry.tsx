import { type FormEvent, useRef, useState } from 'react'
import { formatDay } from '../date'
import { type Entry, requestPersistentStorage } from '../db/db'
import { type ParsedEntry, parseLine } from '../parser/parseLine'
import { EntryText, LineInput, ParsePreview } from './EntryLine'

type Props = {
  save: (raw: string, parsed: ParsedEntry) => Promise<Entry>
  /** Csak akkor van megadva, ha nem a mai napra rögzítünk. */
  pastDate?: string
}

type Status = 'idle' | 'saving' | 'saved' | 'failed'

export function QuickEntry({ save, pastDate }: Props) {
  const [text, setText] = useState('')
  const [status, setStatus] = useState<Status>('idle')
  const [last, setLast] = useState<Entry>()

  // A ref azonnal változik, a state csak a következő kirajzoláskor. Gyors dupla
  // koppintásnál ezért a refek döntik el, van-e még mit menteni.
  const textRef = useRef('')
  const savingRef = useRef(false)

  const changeText = (value: string) => {
    textRef.current = value
    setText(value)
  }

  const result = text.trim() ? parseLine(text) : null

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (savingRef.current) return
    const raw = textRef.current
    const parsed = parseLine(raw)
    if (!parsed.ok) return

    savingRef.current = true
    setStatus('saving')
    try {
      setLast(await save(raw, parsed.entry))
      setStatus('saved')
      // Ha mentés közben tovább gépeltél, az új szöveg megmarad.
      if (textRef.current === raw) changeText('')
      void requestPersistentStorage()
    } catch (error) {
      console.error('Sikertelen mentés:', error)
      setStatus('failed')
    } finally {
      savingRef.current = false
    }
  }

  return (
    <form className="line-form" onSubmit={submit}>
      <label htmlFor="quick-entry">
        Mit rögzítesz?{pastDate && <span className="hint"> {formatDay(pastDate)}</span>}
      </label>
      <LineInput
        id="quick-entry"
        value={text}
        onChange={(value) => {
          changeText(value)
          if (!savingRef.current) setStatus('idle')
        }}
      />
      <button type="submit" className="primary-button" disabled={!result?.ok || status === 'saving'}>
        Mentés
      </button>
      <div id="quick-entry-preview" className="preview" aria-live="polite">
        {status === 'failed' && (
          <p className="failure">Nem sikerült menteni. A beírt szöveg megmaradt, próbáld újra.</p>
        )}
        {status === 'saved' && !result && last && (
          <>
            <p className="success">✓ Elmentve</p>
            <p>
              <EntryText entry={last} />
            </p>
          </>
        )}
        <ParsePreview result={result} />
      </div>
    </form>
  )
}
