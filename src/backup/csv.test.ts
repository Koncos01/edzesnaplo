import { expect, test } from 'vitest'
import type { Entry } from '../db/db'
import { parseLine } from '../parser/parseLine'
import { createCsv } from './csv'

const food = { id: 'alap:x', name: 'csirkemell, "sült"', kcal: 165, protein: 31, carbs: null, fat: 3.6 }
const e = (date: string, raw: string): Entry => {
  const result = parseLine(raw, () => [food])
  if (!result.ok) throw new Error(result.error)
  return { ...result.entry, raw, date, id: raw.slice(0, 2), createdAt: 1 }
}

test('szettenként egy sor, a hiányzó adat üres, a tizedesjel pont', () => {
  const { name, csv } = createCsv([
    e('2026-12-24', 'súly 78,4'), e('2026-12-23', 'dip 8,7 +2,5'), e('2026-12-24', 'kaja 650 kcal'),
    e('2026-12-24', 'kaja csirke 200g'), e('2026-12-24', 'lépés 9000'),
  ], new Date(2026, 11, 24, 12))
  expect(name).toBe('edzesnaplo-2026-12-24.csv')
  expect(csv.split('\n')).toEqual([
    'datum,het_hetfo,tipus,nev,szett,ismetles,plusz_suly_kg,kcal,feherje_g,szenhidrat_g,zsir_g,mennyiseg,egyseg,testsuly_kg,lepes,bejegyzes_id,eredeti_sor',
    '2026-12-23,2026-12-21,edzes,Dip,1,8,2.5,,,,,,,,,di,"dip 8,7 +2,5"',
    '2026-12-23,2026-12-21,edzes,Dip,2,7,2.5,,,,,,,,,di,"dip 8,7 +2,5"',
    '2026-12-24,2026-12-21,testsuly,,,,,,,,,,,78.4,,sú,"súly 78,4"',
    '2026-12-24,2026-12-21,kaja,,,,,650,,,,,,,,ka,kaja 650 kcal',
    '2026-12-24,2026-12-21,kaja,"csirkemell, ""sült""",,,,330,62,,7.2,200,g,,,ka,kaja csirke 200g',
    '2026-12-24,2026-12-21,lepes,,,,,,,,,,,,9000,lé,lépés 9000',
    '',
  ])
})
