import { describe, expect, test } from 'vitest'
import type { Entry } from '../db/db'
import { parseLine } from '../parser/parseLine'
import { createBackup, isBackupDue, readBackup } from './backup'

const entries: Entry[] = ['húzódzkodás 4x8 +10', 'muscle-up 5,4,3', 'kaja 650 kcal 45f', 'súly 78,4'].map((raw, i) => {
  const result = parseLine(raw)
  if (!result.ok) throw new Error(result.error)
  return { ...result.entry, raw, id: `id-${i}`, date: '2026-12-24', createdAt: 1000 + i }
})
const file = (changes: object) =>
  JSON.stringify({ ...JSON.parse(createBackup(entries).json), ...changes })

test('az exportált fájl változatlanul visszaolvasható', () => {
  const { name, json } = createBackup(entries, new Date('2026-12-23T23:05:00Z'))
  expect(name).toBe('edzesnaplo-2026-12-24.json')
  expect(readBackup(json)).toEqual({ ok: true, entries })
})

test('fájlon belül ismétlődő bejegyzés egyszer számít', () => {
  expect(readBackup(file({ entries: [...entries, entries[0]] }))).toEqual({ ok: true, entries })
})

describe('hibás fájlok', () => {
  test.each([
    ['', 'sérült'],
    [createBackup(entries).json.slice(0, -20), 'sérült'],
    ['null', 'nem az Edzésnapló'],
    ['[]', 'nem az Edzésnapló'],
    [file({ app: 'mas' }), 'nem az Edzésnapló'],
    [file({ entries: {} }), 'nem az Edzésnapló'],
    [file({ formatVersion: 'x' }), 'verziója'],
    [file({ formatVersion: 2 }), 'frissítsd az appot'],
  ])('%#', (json, message) => {
    const result = readBackup(json)
    expect(!result.ok && result.error).toContain(message)
  })

  const [workout, , food, weight] = entries
  test.each([
    null,
    'szöveg',
    { ...weight, id: '' },
    { ...weight, date: '2026-02-30' },
    { ...weight, createdAt: 'ma' },
    { ...weight, raw: undefined },
    { ...weight, kg: '78' },
    { ...weight, type: 'steps' },
    { ...food, kcal: null },
    { ...food, protein: -1 },
    { ...food, fat: undefined },
    { ...workout, sets: [] },
    { ...workout, sets: [{ reps: 8, addedKg: 0 }, { reps: 1.5, addedKg: 0 }] },
  ])('egy hibás bejegyzés miatt az egész fájlt elutasítja: %#', (bad) => {
    expect(readBackup(file({ entries: [workout, bad] }))).toEqual({
      ok: false, error: 'A fájl 2. bejegyzése hibás.',
    })
  })
})

describe('emlékeztető', () => {
  const at = (day: number) => new Date(2026, 11, day, 23, 50).getTime()
  test('7 nappal az utolsó export után', () => {
    expect(isBackupDue(at(10), at(1), '2026-12-16')).toBe(false)
    expect(isBackupDue(at(10), at(1), '2026-12-17')).toBe(true)
  })
  test('ha még nem volt export, az első bejegyzéstől számol', () => {
    expect(isBackupDue(null, at(10), '2026-12-16')).toBe(false)
    expect(isBackupDue(null, at(10), '2026-12-17')).toBe(true)
  })
  test('üres naplónál nem szól', () => {
    expect(isBackupDue(null, null, '2026-12-17')).toBe(false)
    expect(isBackupDue(at(1), null, '2026-12-17')).toBe(false)
  })
})
