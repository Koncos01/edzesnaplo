import { type FormEvent, useRef, useState } from 'react'
import { formatDay } from '../date'
import { type Entry, requestPersistentStorage } from '../db/db'
import { type ParsedEntry, parseLine } from '../parser/parseLine'
import type { FoodIndex } from '../foods/foodIndex'
import { suggest } from '../suggest'
import { EntryText, LineInput, ParsePreview, StepsNotice } from './EntryLine'
import { FoodForm } from './FoodForm'
import { FoodHelp, toFoodLine } from './FoodHelp'

type Props = {
  save: (raw: string, parsed: ParsedEntry) => Promise<Entry>
  /** Csak akkor van megadva, ha nem a mai napra rögzítünk. */
  pastDate?: string
  foods: FoodIndex
  /** Korábbi sorok a javaslatokhoz, a legfrissebb elöl. */
  recentLines?: readonly string[]
  /** Az adott napra már rögzített lépésszám. */
  currentSteps?: number
}

type Status = 'idle' | 'saving' | 'saved' | 'failed'

export function QuickEntry({ save, pastDate, foods, recentLines = [], currentSteps }: Props) {
  const [text, setText] = useState('')
  const [status, setStatus] = useState<Status>('idle')
  const [last, setLast] = useState<Entry>()
  const [adding, setAdding] = useState<{ name: string; amount: string } | null>(null)
  const [focused, setFocused] = useState(false)
  const [pasteFailed, setPasteFailed] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  // A ref azonnal változik, a state csak a következő kirajzoláskor. Gyors dupla
  // koppintásnál ezért a refek döntik el, van-e még mit menteni.
  const textRef = useRef('')
  const savingRef = useRef(false)

  const changeText = (value: string) => {
    textRef.current = value
    setText(value)
  }

  /** Koppintással kitöltött sor; a kurzor a mezőbe kerül, hogy folytatható legyen. */
  const fill = (value: string) => {
    changeText(value)
    setStatus('idle')
    inputRef.current?.focus()
  }

  const paste = async () => {
    setPasteFailed(false)
    try {
      const copied = (await navigator.clipboard.readText()).trim()
      if (!copied) throw new Error('Üres a vágólap.')
      fill(copied.split('\n')[0]!.trim())
    } catch (error) {
      console.error('Sikertelen beillesztés:', error)
      setPasteFailed(true)
    }
  }

  const result = text.trim() ? parseLine(text, foods.match) : null
  const problem = result && !result.ok ? result.food : undefined

  // Üres mezőnél csak gépeléshez készülve látszanak, hogy ne tolják lejjebb a napi nézetet.
  const suggestions = !problem && (text.trim() || focused) ? suggest(text, recentLines, foods) : []

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (savingRef.current) return
    const raw = textRef.current
    const parsed = parseLine(raw, foods.match)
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
    <>
    {adding && (
      <FoodForm
        initialName={adding.name}
        foods={foods}
        onCancel={() => setAdding(null)}
        onSaved={(food) => {
          setAdding(null)
          fill(toFoodLine(food, adding.amount))
        }}
      />
    )}
    <form className="line-form" onSubmit={submit} hidden={!!adding}>
      <label htmlFor="quick-entry">
        Mit rögzítesz?{pastDate && <span className="hint"> {formatDay(pastDate)}</span>}
      </label>
      <LineInput
        id="quick-entry"
        inputRef={inputRef}
        onFocusChange={setFocused}
        value={text}
        onChange={(value) => {
          changeText(value)
          setPasteFailed(false)
          if (!savingRef.current) setStatus('idle')
        }}
      />
      <div className="button-row">
        <button type="submit" className="primary-button" disabled={!result?.ok || status === 'saving'}>
          Mentés
        </button>
        <button type="button" className="secondary-button" onClick={paste}>
          Beillesztés
        </button>
      </div>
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
        {result?.ok && result.entry.type === 'steps' && <StepsNotice current={currentSteps} />}
        {pasteFailed && (
          <p className="hint">
            Nem sikerült beilleszteni. Lehet, hogy üres a vágólap, vagy nem engedélyezted. Hosszan a mezőre nyomva
            is beillesztheted.
          </p>
        )}
      </div>
      {suggestions.length > 0 && (
        <div className="choices">
          <ul aria-label="Javaslatok">
            {suggestions.map(({ line, label }) => (
              <li key={line}>
                <button type="button" onPointerDown={(event) => event.preventDefault()} onClick={() => fill(line)}>
                  {label}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {problem && (
        <FoodHelp problem={problem} onChoose={fill} onAdd={(name, amount) => setAdding({ name, amount })} />
      )}
    </form>
    </>
  )
}
