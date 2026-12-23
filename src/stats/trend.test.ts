import { expect, test } from 'vitest'
import type { Entry } from '../db/db'
import { parseLine } from '../parser/parseLine'
import { trendStart, weeklyTrend } from './trend'

const e = (date: string, raw: string): Entry => {
  const result = parseLine(raw)
  if (!result.ok) throw new Error(result.error)
  return { ...result.entry, raw, date, id: date + raw, createdAt: 1 }
}

test('12 hét, a hiányzó hét null, nem 0; a mai kaja nem számít', () => {
  const today = '2026-12-24'
  const weeks = weeklyTrend([
    e('2026-10-05', 'súly 82'), e('2026-12-15', 'kaja 2000 kcal 100f'), e('2026-12-16', 'kaja 3000 kcal'),
    e('2026-12-22', 'lépés 9000'), e('2026-12-24', 'kaja 100 kcal'),
  ], today)
  expect(trendStart(today)).toBe('2026-10-05')
  expect(weeks.map((w) => w.monday)).toHaveLength(12)
  expect(weeks[0]).toMatchObject({ monday: '2026-10-05', bodyWeight: { value: 82, days: 1 }, inProgress: false })
  expect(weeks[5]!.kcal).toEqual({ value: null, days: 0 })
  expect(weeks[10]).toMatchObject({ kcal: { value: 2500, days: 2 }, protein: { value: 100, days: 1 } })
  expect(weeks[11]).toMatchObject({ kcal: { value: null }, steps: { value: 9000 }, inProgress: true })
})
