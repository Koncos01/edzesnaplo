import { expect, test } from 'vitest'
import { createFoodIndex } from './foods/foodIndex'
import { suggest } from './suggest'

const foods = createFoodIndex([
  { id: 'a', name: 'húsleves, főtt', kcal: 50, protein: 4, carbs: 3, fat: 2 },
])
const recent = ['húzódzkodás 4x8 +10', 'kaja csirkemell, sült 200 g', 'muscle-up 5,4,3', 'húzódzkodás 3x8', 'a 1', 'b 1', 'c 1']
const lines = (text: string) => suggest(text, recent, foods).map((s) => s.line)

test('üres mezőnél a legutóbbi öt sor', () => expect(lines('')).toEqual(recent.slice(0, 5)))
test('szókezdetre keres, ékezet nélkül is, bárhol a sorban', () => {
  expect(lines('huz')).toEqual(['húzódzkodás 4x8 +10', 'húzódzkodás 3x8'])
  expect(lines('csirke')).toEqual(['kaja csirkemell, sült 200 g'])
  expect(lines('kaja csi')).toEqual(['kaja csirkemell, sült 200 g'])
})
test('a már beírt sort nem javasolja', () => expect(lines('húzódzkodás 3x8')).toEqual([]))
test('étel a kaja szó nélkül is, a mennyiség helye üresen', () => {
  expect(lines('leves')).toEqual([])
  expect(lines('husl')).toEqual(['kaja húsleves, főtt '])
})
