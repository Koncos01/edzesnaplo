import { type FormEvent, useEffect, useState } from 'react'
import { type Goals, getGoals, setGoals } from '../db/db'
import { fmt } from '../describeEntry'

const FIELDS = [
  ['kcal', 'Napi kalória (kcal)', 10000],
  ['protein', 'Napi fehérje (g)', 1000],
] as const

type Texts = Record<keyof Goals, string>

export function GoalsView() {
  const [texts, setTexts] = useState<Texts | null>(null)
  const [message, setMessage] = useState<{ kind: 'success' | 'failure'; text: string } | null>(null)

  useEffect(() => {
    getGoals().then(
      ({ kcal, protein }) => setTexts({ kcal: kcal ? fmt(kcal) : '', protein: protein ? fmt(protein) : '' }),
      (error: unknown) => {
        console.error('Sikertelen olvasás:', error)
        setMessage({ kind: 'failure', text: 'A céljaidat most nem sikerült beolvasni.' })
      },
    )
  }, [])

  if (!texts) return message && <p className={message.kind}>{message.text}</p>

  const parse = (field: keyof Goals, max: number) => {
    const text = texts[field].trim()
    if (!text) return undefined
    const value = /^\d+(?:[.,]\d+)?$/.test(text) ? Number(text.replace(',', '.')) : NaN
    return value > 0 && value <= max ? value : null
  }
  const invalid = FIELDS.find(([field, , max]) => parse(field, max) === null)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (invalid) return
    const goals: Goals = {}
    for (const [field, , max] of FIELDS) {
      const value = parse(field, max)
      if (value) goals[field] = value
    }
    try {
      await setGoals(goals)
      setMessage({ kind: 'success', text: '✓ Elmentve' })
    } catch (error) {
      console.error('Sikertelen mentés:', error)
      setMessage({ kind: 'failure', text: 'Nem sikerült menteni, próbáld újra.' })
    }
  }

  return (
    <form className="line-form" onSubmit={submit} aria-label="Célok">
      <h2 className="page-title">Célok</h2>
      {FIELDS.map(([field, label]) => (
        <div key={field} className="field">
          <label htmlFor={`goal-${field}`}>{label}</label>
          <input
            id={`goal-${field}`}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={texts[field]}
            onChange={(event) => {
              setTexts({ ...texts, [field]: event.target.value })
              setMessage(null)
            }}
          />
        </div>
      ))}
      <button type="submit" className="primary-button" disabled={!!invalid}>
        Mentés
      </button>
      <div className="preview" aria-live="polite">
        {invalid && <p className="hint">{invalid[1]}: 0 és {invalid[2]} közötti számot írj, vagy hagyd üresen.</p>}
        {message && <p className={message.kind}>{message.text}</p>}
      </div>
      <p className="muted form-note">Egyik sem kötelező. Amit üresen hagysz, ahhoz nem mutat célt az app.</p>
    </form>
  )
}
