import { useEffect, useState } from 'react'
import { removeFood, resetFood } from '../db/db'
import { fmt } from '../describeEntry'
import { LIDL_SOURCE } from '../foods/catalog'
import type { Food, OwnFood } from '../foods/food'
import { useFoods } from '../hooks/useFoods'
import { FoodForm } from './FoodForm'
import { FoodTag } from './FoodHelp'

const LIMIT = 50
const UNDO_MS = 10_000

const macros = (food: Food) =>
  ([['F', food.protein], ['Sz', food.carbs], ['Zs', food.fat]] as const)
    .map(([name, grams]) => `${name}: ${grams === null ? '–' : fmt(grams)}`)
    .join(', ')

export function FoodsView() {
  const foods = useFoods()
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<Food | 'new' | null>(null)
  const [deleted, setDeleted] = useState<{ food: Food; before: OwnFood | undefined } | null>(null)
  const [failure, setFailure] = useState('')

  useEffect(() => {
    if (!deleted || failure) return
    const timer = setTimeout(() => setDeleted(null), UNDO_MS)
    return () => clearTimeout(timer)
  }, [deleted, failure])

  const remove = async (food: Food) => {
    try {
      setFailure('')
      setDeleted({ food, before: await removeFood(food) })
      setEditing(null)
    } catch (error) {
      console.error('Sikertelen törlés:', error)
      setFailure('Nem sikerült törölni, próbáld újra.')
    }
  }

  const undo = async () => {
    try {
      await resetFood(deleted!.food.id, deleted!.before)
      setDeleted(null)
      setFailure('')
    } catch (error) {
      console.error('Sikertelen visszaállítás:', error)
      setFailure('Nem sikerült visszaállítani, próbáld újra.')
    }
  }

  if (editing) {
    return (
      <>
        {failure && <p className="failure">{failure}</p>}
        <FoodForm
          food={editing === 'new' ? undefined : editing}
          initialName={editing === 'new' ? query : undefined}
          foods={foods}
          onSaved={() => setEditing(null)}
          onCancel={() => setEditing(null)}
          onDelete={remove}
        />
      </>
    )
  }

  const found = foods.search(query, LIMIT + 1)
  return (
    <>
      <div className="line-form">
        <label htmlFor="food-search">Ételek ({foods.foods.length})</label>
        <input
          id="food-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Keresés, például: csirke sült"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
        />
        <button type="button" className="secondary-button" onClick={() => setEditing('new')}>
          Új étel felvétele
        </button>
      </div>
      <p className="muted form-note">
        100 g-ra, folyadéknál 100 ml-re. F: fehérje, Sz: szénhidrát, Zs: zsír. Koppints rá a módosításhoz.
      </p>
      {found.length === 0 && <p className="muted">Nincs ilyen étel.</p>}
      <ul className="entry-list" aria-label="Ételek">
        {found.slice(0, LIMIT).map((food) => (
          <li key={food.id}>
            <button type="button" onClick={() => setEditing(food)}>
              <span>
                <strong>{food.name}</strong> <FoodTag id={food.id} />
                {'updatedAt' in food && !food.id.startsWith('sajat:') && <span className="tag">javítva</span>}
                <br />
                <span className="muted">
                  {fmt(food.kcal)} kcal, {macros(food)}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {found.length > LIMIT && <p className="muted">Csak az első {LIMIT} látszik. Szűkítsd a keresést.</p>}

      <section className="card" aria-label="Források">
        <h3>Honnan vannak az adatok?</h3>
        <p className="note">
          <strong>becslés:</strong> átlagos érték az USDA FoodData Central (SR Legacy) táblázatából. A kész ételek
          receptből számolt becslések, a tiéd eltérhet.
        </p>
        <p className="note">
          <strong>Lidl:</strong> ©{' '}
          <a href={LIDL_SOURCE.url} target="_blank" rel="noreferrer">
            {LIDL_SOURCE.name}
          </a>{' '}
          közreműködői,{' '}
          <a href={LIDL_SOURCE.licenseUrl} target="_blank" rel="noreferrer">
            {LIDL_SOURCE.license}
          </a>
          . Önkéntesek töltik fel, ezért a csomagoláson lévő érték a mérvadó.
        </p>
      </section>

      {deleted && (
        <div className="undo-bar" role="status">
          <p>{failure || `Törölve: ${deleted.food.name}`}</p>
          <button type="button" className="secondary-button" onClick={undo}>
            Visszavonás
          </button>
        </div>
      )}
    </>
  )
}
