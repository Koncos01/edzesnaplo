import { describe, expect, test } from 'vitest'
import base from '../../data/alapetelek.json'
import lidl from '../../data/lidl.json'
// @ts-expect-error a script sima JavaScript
import { DISHES } from '../../scripts/alapetelek-lista.mjs'
// @ts-expect-error a script sima JavaScript
import { FIELDS, computeDish } from '../../scripts/recept.mjs'

type Row = { id: string; name: string; category: string; kcal: number; protein: number; carbs: number; fat: number }
const all: Row[] = [...base, ...lidl.foods]

test('elég étel van, és minden azonosító és név egyedi', () => {
  expect(base.length).toBeGreaterThanOrEqual(120)
  expect(lidl.foods.length).toBe(500)
  expect(new Set(all.map((f) => f.id)).size).toBe(all.length)
  expect(new Set(all.map((f) => f.name.toLowerCase())).size).toBe(all.length)
  for (const f of base) expect(f.id).toMatch(/^alap:[a-z0-9-]+$/)
  for (const f of lidl.foods) expect(f.id).toMatch(/^lidl:\d{8,14}$/)
})

test('minden érték megvan és lehetséges', () => {
  for (const f of all) {
    for (const value of [f.kcal, f.protein, f.carbs, f.fat]) expect(value, f.name).toBeGreaterThanOrEqual(0)
    expect(f.kcal, f.name).toBeLessThanOrEqual(902)
    expect(f.protein + f.carbs + f.fat, f.name).toBeLessThanOrEqual(101)
    expect(f.name.trim() && f.category, f.id).toBeTruthy()
  }
})

test('az alapételeknél a kcal egyezik a makrókkal', () => {
  // A fűszerpaprikában sok a rost, a sörben alkohol van.
  const exceptions = ['alap:fuszerpaprika', 'alap:sor']
  const off = base.filter((f) => {
    const difference = Math.abs(f.kcal - (4 * f.protein + 4 * f.carbs + 9 * f.fat))
    return difference > 20 && difference > f.kcal * 0.15
  })
  expect(off.map((f) => f.id).filter((id) => !exceptions.includes(id))).toEqual([])
})

test('ahol a főzés számít, ott az állapot a névben van', () => {
  for (const f of base.filter((f) => ['Csirke', 'Darált hús', 'Rizs', 'Tészta', 'Kész étel'].includes(f.category))) {
    expect(f.name).toMatch(/, (nyers|száraz|főtt|sült)$/)
  }
})

test('a források meg vannak jelölve', () => {
  for (const f of base) expect(f.source, f.id).toBeTruthy()
  expect(lidl.source.license).toContain('ODbL')
})

describe('a kész ételek a receptből újraszámolva is ugyanazok', () => {
  const byId = new Map<string, Row>(base.map((f) => [f.id, f]))
  test.each(DISHES as [string, string, number, Record<string, number>][])('%s', (id, _name, cooked, ingredients) => {
    const food = [...byId.values()].find((f) => f.id === id || f.id === `alap:${id}`)!
    const byShortId = new Map([...byId].flatMap(([key, f]) => [[key, f], [key.replace('alap:', ''), f]] as const))
    const computed = computeDish(cooked, ingredients, byShortId)
    for (const field of FIELDS as (keyof Row)[]) expect(food[field]).toBe(computed[field])
  })
})
