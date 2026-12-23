import { useState } from 'react'
import { fmt } from '../describeEntry'
import { type Food, foodOrigin } from '../foods/food'
import type { FoodProblem } from '../parser/parseLine'

const FIRST = 6

/** A beviteli sor a kiválasztott étel teljes nevével; mennyiség nélkül a végén szóköz marad. */
export const toFoodLine = (food: Food, amount: string) => `kaja ${food.name} ${amount}`

export function FoodTag({ id }: { id: string }) {
  const origin = foodOrigin(id)
  return <span className="tag">{origin === 'alap' ? 'becslés' : origin === 'lidl' ? 'Lidl' : 'saját'}</span>
}

type Props = {
  problem: FoodProblem
  onChoose: (line: string) => void
  onAdd: (name: string, amount: string) => void
}

/** Több illő ételnél választás, ismeretlen ételnél felvétel. */
export function FoodHelp({ problem, onChoose, onAdd }: Props) {
  // Csak ennél a találatlistánál marad nyitva, új keresésnél újra a rövid lista látszik.
  const [expanded, setExpanded] = useState('')

  if (problem.kind === 'unknown') {
    return (
      <button type="button" className="secondary-button" onClick={() => onAdd(problem.name, problem.amount)}>
        Felvétel: {problem.name}
      </button>
    )
  }
  const { candidates, amount } = problem
  const listKey = candidates.map((f) => f.id).join()
  const shown = candidates.slice(0, expanded === listKey ? 50 : FIRST)
  const more = Math.min(candidates.length, 50) - shown.length
  return (
    <div className="choices">
      <ul aria-label="Melyik étel?">
        {shown.map((food) => (
          <li key={food.id}>
            <button type="button" onClick={() => onChoose(toFoodLine(food, amount))}>
              <span>
                {food.name}
                <br />
                <span className="muted">{fmt(food.kcal)} kcal / 100 {food.gramsPerMl === 1 ? 'ml' : 'g'}</span>
              </span>
              <FoodTag id={food.id} />
            </button>
          </li>
        ))}
      </ul>
      {more > 0 && (
        <button type="button" className="secondary-button" onClick={() => setExpanded(listKey)}>
          További {more} találat
        </button>
      )}
      {candidates.length > 50 && more === 0 && <p className="muted">Írj be többet a névből a szűkítéshez.</p>}
    </div>
  )
}
