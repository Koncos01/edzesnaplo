import { describe, expect, test } from 'vitest'
import { parseLine } from '../parser/parseLine'
import { BUILT_IN_FOODS } from './catalog'
import type { Food, OwnFood } from './food'
import { createFoodIndex, toFoodKey } from './foodIndex'

const food = (id: string, name: string, more: Partial<Food> = {}): Food => ({
  id, name, kcal: 100, protein: 10, carbs: 5, fat: 2, ...more,
})
const names = (foods: Food[]) => foods.map((f) => f.name)

test('kulcs: ékezet, kisbetű, írásjel nélkül, a tizedes megmarad', () => {
  expect(toFoodKey('  Csirkemell,  SÜLT ')).toBe('csirkemell sult')
  expect(toFoodKey('Tej 2,8% (Pilos)')).toBe('tej 2.8 pilos')
})

describe('beépített ételek', () => {
  const index = createFoodIndex(BUILT_IN_FOODS)

  test('minden étel a teljes nevével egyértelmű', () => {
    for (const f of BUILT_IN_FOODS) expect(index.match(f.name).map((x) => x.id), f.name).toEqual([f.id])
  })

  test('minden étel teljes nevéből, mennyiséggel, számolható bejegyzés lesz', () => {
    for (const f of BUILT_IN_FOODS) {
      const result = parseLine(`kaja ${f.name} 100 g`, index.match)
      expect(result, f.name).toMatchObject({ ok: true, entry: { kcal: Math.round(f.kcal), items: [{ foodId: f.id }] } })
    }
  })

  test('a csirkemell nem egyértelmű, az állapotok elöl vannak', () => {
    const found = names(index.match('csirkemell'))
    expect(found.slice(0, 3).sort()).toEqual(['csirkemell, főtt', 'csirkemell, nyers', 'csirkemell, sült'])
    expect(found.length).toBeGreaterThan(3)
  })

  test('szórend és ékezet nem számít, az idegen név is kereshető', () => {
    expect(names(index.match('sult csirkemell'))).toContain('csirkemell, sült')
    expect(names(index.search('basmati rice golden'))).toContain('basmati rizs, nyers (Golden Sun)')
    expect(index.match('unikornis')).toEqual([])
  })
})

describe('saját ételek', () => {
  const builtIn = [food('alap:a', 'vaj'), food('lidl:1', 'vaj (Pilos)'), food('alap:b', 'vajas kifli')]
  const own = (f: Food, more: Partial<OwnFood> = {}): OwnFood => ({ ...f, updatedAt: 1, ...more })

  test('a javított étel a beépített helyére lép, a rejtett eltűnik', () => {
    const index = createFoodIndex(builtIn, [
      own({ ...builtIn[0]!, kcal: 740 }), own(builtIn[2]!, { hidden: true }),
    ])
    expect(index.match('vaj')).toEqual([expect.objectContaining({ id: 'alap:a', kcal: 740 })])
    expect(index.get('alap:b')).toBeUndefined()
    expect(index.foods).toHaveLength(2)
  })

  test('sorrend: használt, saját, alap, Lidl', () => {
    const index = createFoodIndex(builtIn, [own(food('sajat:1', 'vajas süti'))], new Map([['lidl:1', 5]]))
    expect(names(index.search(''))).toEqual(['vaj (Pilos)', 'vajas süti', 'vaj', 'vajas kifli'])
    expect(index.search('', 2)).toHaveLength(2)
  })
})
