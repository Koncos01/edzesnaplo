import { expect, test } from 'vitest'
import type { Entry } from '../db/db'
import { parseLine } from '../parser/parseLine'
import { compareWeeks } from './week'

let n = 0
const e = (date: string, raw: string): Entry => {
  const result = parseLine(raw)
  if (!result.ok) throw new Error(result.error)
  return { ...result.entry, raw, date, id: `${++n}`, createdAt: n }
}

// 2026-12-21 hétfő; az előző hét hétfője 2026-12-14.
const MON = '2026-12-21'
const LATER = '2027-02-01'

test('a kihagyott nap hiányzó adat, nem 0 kcal', () => {
  const week = compareWeeks([
    e('2026-12-21', 'kaja 300 kcal 20f'), e('2026-12-21', 'kaja 300 kcal 30f'), e('2026-12-24', 'kaja 800 kcal 70f'),
  ], MON, LATER)
  expect(week.current.kcal).toEqual({ value: 700, days: 2 })
  expect(week.current.protein).toEqual({ value: 60, days: 2 })
  expect(week.previous.kcal).toEqual({ value: null, days: 0 })
  expect(week.inProgress).toBe(false)
})

test('hiányos fehérjéjű nap kimarad a fehérjeátlagból, a kcal-átlagból nem', () => {
  const week = compareWeeks([
    e('2026-12-21', 'kaja 500 kcal 100f'), e('2026-12-22', 'kaja 500 kcal 40f'), e('2026-12-22', 'kaja 500 kcal'),
  ], MON, LATER)
  expect(week.current.protein).toEqual({ value: 100, days: 1 })
  expect(week.current.kcal).toEqual({ value: 750, days: 2 })
})

test('testsúly: a nap utolsó mérése számít', () => {
  const week = compareWeeks([
    e('2026-12-21', 'súly 80'), e('2026-12-21', 'súly 79'), e('2026-12-23', 'súly 78'),
  ].reverse(), MON, LATER)
  expect(week.current.bodyWeight).toEqual({ value: 78.5, days: 2 })
})

test('vasárnap és hétfő között válik el a két hét', () => {
  const week = compareWeeks([
    e('2026-12-13', 'guggolás 100'), e('2026-12-14', 'guggolás 1'), e('2026-12-20', 'guggolás 2'),
    e('2026-12-21', 'guggolás 10'), e('2026-12-27', 'guggolás 20'), e('2026-12-28', 'guggolás 100'),
  ], MON, LATER)
  expect(week.exercises[0]!.previous!.reps).toBe(3)
  expect(week.exercises[0]!.current!.reps).toBe(30)
})

test('félkész hét: azonos napok, a mai kaja nélkül, a mai edzéssel és testsúllyal', () => {
  const week = compareWeeks([
    e('2026-12-14', 'kaja 2000 kcal'), e('2026-12-16', 'kaja 9000 kcal'), e('2026-12-16', 'guggolás 8'),
    e('2026-12-17', 'guggolás 50'), e('2026-12-17', 'súly 90'), e('2026-12-16', 'súly 80'),
    e('2026-12-21', 'kaja 2200 kcal'), e('2026-12-23', 'kaja 300 kcal'), e('2026-12-23', 'guggolás 10'),
    e('2026-12-23', 'súly 79'),
  ], MON, '2026-12-23')
  expect(week).toMatchObject({
    inProgress: true, comparedDays: 3,
    current: { kcal: { value: 2200, days: 1 }, bodyWeight: { value: 79, days: 1 } },
    previous: { kcal: { value: 2000, days: 1 }, bodyWeight: { value: 80, days: 1 } },
  })
  expect(week.exercises[0]).toMatchObject({ current: { reps: 10 }, previous: { reps: 8 } })
})

test('hétfőn még nincs lezárt nap; vasárnap még félkész, másnap már lezárt', () => {
  const food = [e('2026-12-21', 'kaja 500 kcal'), e('2026-12-27', 'kaja 700 kcal')]
  expect(compareWeeks(food, MON, MON)).toMatchObject({ comparedDays: 1, current: { kcal: { value: null, days: 0 } } })
  expect(compareWeeks(food, MON, '2026-12-27')).toMatchObject({ inProgress: true, comparedDays: 7, current: { kcal: { value: 500 } } })
  expect(compareWeeks(food, MON, '2026-12-28')).toMatchObject({ inProgress: false, current: { kcal: { value: 600 } } })
})

test('legjobb szettek: legnehezebb és legtöbb ismétlés külön', () => {
  const [row] = compareWeeks([
    e('2026-12-21', 'húzódzkodás 15,12'), e('2026-12-22', 'Huzodzkodas 8,6 +10'), e('2026-12-23', 'húzódzkodás 5,7 +10'),
    e('2026-12-15', 'húzódzkodás 12'),
  ], MON, LATER).exercises
  expect(row).toEqual({
    key: 'huzodzkodas', name: 'Húzódzkodás',
    current: { reps: 53, mostReps: { reps: 15, addedKg: 0 }, heaviest: { reps: 8, addedKg: 10 } },
    previous: { reps: 12, mostReps: { reps: 12, addedKg: 0 }, heaviest: null },
  })
})

test('csak az előző héten végzett gyakorlat is látszik', () => {
  expect(compareWeeks([e('2026-12-15', 'muscle-up 5')], MON, LATER).exercises).toMatchObject([
    { name: 'Muscle-up', current: null, previous: { reps: 5 } },
  ])
})

test.each([
  ['évváltás', '2026-12-28', '2027-01-03', '2026-12-27'],
  ['tavaszi óraátállítás', '2026-03-23', '2026-03-29', '2026-03-22'],
  ['őszi óraátállítás', '2026-10-19', '2026-10-25', '2026-10-18'],
])('%s hetében is minden nap a helyén van', (_, monday, sunday, previousSunday) => {
  const [row] = compareWeeks([
    e(monday, 'guggolás 1'), e(sunday, 'guggolás 2'), e(previousSunday, 'guggolás 4'),
  ], monday, LATER).exercises
  expect(row).toMatchObject({ current: { reps: 3 }, previous: { reps: 4 } })
})

test('lépésszám: a mai nap csak holnaptól számít, a kihagyott nap hiányzik', () => {
  const entries = [e('2026-12-21', 'lépés 8000'), e('2026-12-23', 'lépés 10000'), e('2026-12-24', 'lépés 100')]
  expect(compareWeeks(entries, MON, '2026-12-24').current.steps).toEqual({ value: 9000, days: 2 })
  expect(compareWeeks(entries, MON, '2026-12-25').current.steps.days).toBe(3)
  expect(compareWeeks(entries, MON, '2026-12-25').previous.steps).toEqual({ value: null, days: 0 })
})
