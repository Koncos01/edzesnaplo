import { type FormEvent, useEffect, useRef, useState } from 'react'
import { type Entry, getLastEntry, requestPersistentStorage, saveEntry } from '../db/db'
import { describeEntry } from '../describeEntry'
import { type ParsedEntry, parseLine } from '../parser/parseLine'

type Props = {
  save?: (raw: string, parsed: ParsedEntry) => Promise<Entry>
  loadLast?: () => Promise<Entry | undefined>
}

type Status = 'idle' | 'saving' | 'saved' | 'failed'

const defaultSave = (raw: string, parsed: ParsedEntry) => saveEntry(raw, parsed)
const defaultLoadLast = () => getLastEntry()

const savedAt = new Intl.DateTimeFormat('hu', { dateStyle: 'medium', timeStyle: 'short' })

export function QuickEntry({ save = defaultSave, loadLast = defaultLoadLast }: Props) {
  const [text, setText] = useState('')
  const [status, setStatus] = useState<Status>('idle')
  const [last, setLast] = useState<Entry>()
  const [loadFailed, setLoadFailed] = useState(false)

  // A ref azonnal változik, a state csak a következő kirajzoláskor. Gyors dupla
  // koppintásnál ezért a refek döntik el, van-e még mit menteni.
  const textRef = useRef('')
  const savingRef = useRef(false)

  const changeText = (value: string) => {
    textRef.current = value
    setText(value)
  }

  useEffect(() => {
    let stopped = false
    loadLast().then(
      // Ha közben már mentettél, az a frissebb.
      (entry) => !stopped && setLast((current) => current ?? entry),
      () => !stopped && setLoadFailed(true),
    )
    return () => {
      stopped = true
    }
  }, [loadLast])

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
      const entry = await save(raw, parsed.entry)
      setLast(entry)
      setLoadFailed(false)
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
    <>
      <form className="quick-entry" onSubmit={submit}>
        <label htmlFor="quick-entry">Mit rögzítesz?</label>
        <input
          id="quick-entry"
          type="text"
          value={text}
          onChange={(event) => {
            changeText(event.target.value)
            if (!savingRef.current) setStatus('idle')
          }}
          placeholder="húzódzkodás 4x8 +10"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="done"
          aria-describedby="preview"
        />
        <button type="submit" className="primary-button" disabled={!result?.ok || status === 'saving'}>
          Mentés
        </button>
        <div id="preview" className="preview" aria-live="polite">
          {status === 'failed' && (
            <p className="failure">Nem sikerült menteni. A beírt szöveg megmaradt, próbáld újra.</p>
          )}
          {status === 'saved' && !result && <p className="success">✓ Elmentve</p>}
          {result?.ok && <EntryText entry={result.entry} />}
          {result && !result.ok && <p className="hint">{result.error}</p>}
        </div>
      </form>

      {last && (
        <section className="last-entry" aria-label="Utoljára mentve">
          <h2>Utoljára mentve</h2>
          <EntryText entry={last} />
          <p className="muted">{savedAt.format(last.createdAt)}</p>
        </section>
      )}
      {loadFailed && <p className="failure">A korábbi bejegyzéseket most nem sikerült beolvasni.</p>}
    </>
  )
}

function EntryText({ entry }: { entry: ParsedEntry }) {
  const { title, detail } = describeEntry(entry)
  return (
    <p>
      <strong>{title}:</strong> {detail}
    </p>
  )
}
