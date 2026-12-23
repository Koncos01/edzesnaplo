import { expect, test } from 'vitest'
import { parseLine } from '../parser/parseLine'
import { sumFood } from './day'

const entries = (...lines: string[]) =>
  lines.map((line) => {
    const result = parseLine(line)
    if (!result.ok) throw new Error(result.error)
    return result.entry
  })

test('több étel összeadódik, más bejegyzés nem számít bele', () => {
  expect(sumFood(entries('kaja 650 kcal 45f 60sz 20zs', 'súly 78', 'kaja 350 kcal 5,5f 40sz 10zs', 'guggolás 3x10'))).toEqual({
    meals: 2, kcal: 1000,
    protein: { grams: 50.5, missing: 0 }, carbs: { grams: 100, missing: 0 }, fat: { grams: 30, missing: 0 },
  })
})
test('hiányzó makró nem 0, és jelzi, hány ételnél hiányzik', () => {
  expect(sumFood(entries('kaja 650 kcal 45f', 'kaja 100 kcal 0zs'))).toMatchObject({
    protein: { grams: 45, missing: 1 }, carbs: { grams: null, missing: 2 }, fat: { grams: 0, missing: 1 },
  })
})
test('étel nélküli nap hiányzó adat', () => {
  expect(sumFood([])).toBeNull()
  expect(sumFood(entries('súly 78'))).toBeNull()
})
