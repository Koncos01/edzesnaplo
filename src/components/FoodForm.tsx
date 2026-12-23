import { type FormEvent, useEffect, useRef, useState } from 'react'
import { saveFood } from '../db/db'
import { fmt } from '../describeEntry'
import type { Food } from '../foods/food'
import { type FoodIndex, toFoodKey } from '../foods/foodIndex'

type Props = {
  /** Meglévő étel módosításakor. */
  food?: Food
  initialName?: string
  foods: FoodIndex
  onSaved: (food: Food) => void
  onCancel: () => void
  onDelete?: (food: Food) => void
}

const FIELDS = [
  ['kcal', 'Kalória (kcal)', 902],
  ['protein', 'Fehérje (g)', 100],
  ['carbs', 'Szénhidrát (g)', 100],
  ['fat', 'Zsír (g)', 100],
  ['pieceGrams', 'Egy darab tömege (g), ha van', 5000],
] as const

type Field = (typeof FIELDS)[number][0]

/** Üres → null; amit nem ért, arra NaN. */
const toNumber = (text: string) =>
  !text.trim() ? null : /^\d+(?:[.,]\d+)?$/.test(text.trim()) ? Number(text.trim().replace(',', '.')) : NaN

export function FoodForm({ food, initialName = '', foods, onSaved, onCancel, onDelete }: Props) {
  const [name, setName] = useState(food?.name ?? initialName)
  const [texts, setTexts] = useState<Record<Field, string>>(() => {
    const text = (field: Field) => (food?.[field] == null ? '' : fmt(food[field]))
    return {
      kcal: text('kcal'), protein: text('protein'), carbs: text('carbs'), fat: text('fat'),
      pieceGrams: text('pieceGrams'),
    }
  })
  const [liquid, setLiquid] = useState(food?.gramsPerMl !== undefined)
  const [failure, setFailure] = useState('')
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  const values = Object.fromEntries(FIELDS.map(([field]) => [field, toNumber(texts[field])])) as Record<Field, number | null>
  const error = findError()

  function findError(): string {
    if (!/\p{L}/u.test(name)) return 'Adj nevet az ételnek.'
    const key = toFoodKey(name)
    if (foods.foods.some((f) => f.id !== food?.id && toFoodKey(f.name) === key)) {
      return 'Ilyen nevű étel már van. Módosítsd azt az Ételek oldalon, vagy adj más nevet.'
    }
    for (const [field, label, max] of FIELDS) {
      const value = values[field]
      if (Number.isNaN(value)) return `${label}: számot írj, például 12,5`
      if (value !== null && value > max) return `${label}: legfeljebb ${max} lehet.`
    }
    if (values.kcal === null) return 'Add meg a kalóriát.'
    if (values.pieceGrams === 0) return 'A darab tömege legyen nagyobb 0-nál, vagy hagyd üresen.'
    if ((values.protein ?? 0) + (values.carbs ?? 0) + (values.fat ?? 0) > 101) {
      return 'A fehérje, a szénhidrát és a zsír együtt nem lehet több 100 g-nál.'
    }
    return ''
  }

  // Csak figyelmeztetés: a rost, az alkohol és az édesítők miatt a jó érték is eltérhet.
  const { kcal, protein, carbs, fat } = values
  const computed = protein === null || carbs === null || fat === null ? null : 4 * protein + 4 * carbs + 9 * fat
  const suspicious =
    !error && computed !== null && kcal !== null &&
    Math.abs(kcal - computed) > 20 && Math.abs(kcal - computed) > Math.max(kcal, computed) * 0.2

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (error || busyRef.current) return
    busyRef.current = true
    setBusy(true)
    const next: Food = {
      ...food,
      id: food?.id ?? `sajat:${crypto.randomUUID()}`,
      name: name.trim().replace(/\s+/g, ' '),
      kcal: kcal!, protein, carbs, fat,
    }
    delete next.pieceGrams
    delete next.gramsPerMl
    if (values.pieceGrams !== null) next.pieceGrams = values.pieceGrams
    if (liquid) next.gramsPerMl = food?.gramsPerMl ?? 1
    try {
      onSaved(await saveFood(next))
    } catch (cause) {
      console.error('Sikertelen mentés:', cause)
      setFailure('Nem sikerült menteni. A beírt adatok megmaradtak, próbáld újra.')
      busyRef.current = false
      setBusy(false)
    }
  }

  return (
    <form className="line-form" onSubmit={submit} aria-label={food ? 'Étel módosítása' : 'Új étel'}>
      <label htmlFor="food-name">{food ? 'Étel módosítása' : 'Új étel neve'}</label>
      <input
        id="food-name"
        type="text"
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder="például: zabkása, főtt"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
      />
      <div className="button-row">
        <button type="submit" className="primary-button" disabled={!!error || busy}>
          Mentés
        </button>
        <button type="button" className="secondary-button" onClick={onCancel} disabled={busy}>
          Mégse
        </button>
      </div>
      <div className="preview" aria-live="polite">
        {failure && <p className="failure">{failure}</p>}
        {error && <p className="hint">{error}</p>}
        {suspicious && (
          <p className="hint">
            A makrókból kb. {fmt(Math.round(computed!))} kcal jönne ki. Nézd meg, jól írtad-e be. Így is mentheted.
          </p>
        )}
      </div>
      <p className="muted form-note">
        Az értékek {liquid ? '100 ml-re' : '100 grammra'} szólnak, ahogy a csomagoláson van. Amit nem tudsz, hagyd üresen.
      </p>
      <div className="field-grid">
        {FIELDS.map(([field, label]) => (
          <div key={field} className={field === 'pieceGrams' ? 'wide' : undefined}>
            <label htmlFor={`food-${field}`}>{label}</label>
            <input
              id={`food-${field}`}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={texts[field]}
              onChange={(event) => setTexts({ ...texts, [field]: event.target.value })}
            />
          </div>
        ))}
      </div>
      <label className="check">
        <input type="checkbox" checked={liquid} onChange={(event) => setLiquid(event.target.checked)} />
        Folyadék, ml-ben és dl-ben is mérem
      </label>
      {food && <p className="muted form-note">A már elmentett bejegyzéseid nem változnak.</p>}
      {food && onDelete && (
        <button type="button" className="danger-button" onClick={() => onDelete(food)} disabled={busy}>
          Törlés
        </button>
      )}
    </form>
  )
}
