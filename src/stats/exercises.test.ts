import { expect, test } from 'vitest'
import type { Entry } from '../db/db'
import { parseLine } from '../parser/parseLine'
import { groupExercises, weeklyReps } from './exercises'

let n = 0
const e = (date: string, raw: string): Entry => {
  const result = parseLine(raw)
  if (!result.ok) throw new Error(result.error)
  return { ...result.entry, raw, date, id: `${++n}`, createdAt: n }
}
const entries = [
  e('2026-12-24', 'húzódzkodás 3x8 +10'), e('2026-12-01', 'huzodzkodas 12,5'), e('2026-12-01', 'húzódzkodás 9'),
  e('2026-12-10', 'húzódzkodás 12'), e('2026-12-20', 'muscle-up 5'), e('2026-12-20', 'súly 78'),
]

test('csúcsok: egyenlőségnél az első alkalom számít, a napi összeg több bejegyzésből', () => {
  const [pullUp, muscleUp] = groupExercises(entries)
  expect(pullUp).toMatchObject({
    key: 'huzodzkodas', name: 'Húzódzkodás',
    mostReps: { reps: 12, addedKg: 0, date: '2026-12-01' },
    heaviest: { reps: 8, addedKg: 10, date: '2026-12-24' },
    bestDay: { reps: 26, date: '2026-12-01' },
  })
  expect(pullUp!.workouts.map((w) => w.date)).toEqual(['2026-12-24', '2026-12-10', '2026-12-01', '2026-12-01'])
  expect(muscleUp!.heaviest).toBeNull()
})

test('heti ismétlések: a kihagyott hét hiányzó, nem 0', () => {
  const weeks = weeklyReps(groupExercises(entries)[0]!.workouts, '2026-12-24')
  expect(weeks.map((w) => w.average.value)).toEqual([null, null, null, null, null, null, null, null, 26, 12, null, 24])
  expect(weeks[8]!.average.days).toBe(1)
  expect(weeks[11]!.inProgress).toBe(true)
})
