// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { db, getSnapshots, renameExercise, restoreSnapshot, saveEntry } from '../db/db'
import { parseLine, toExerciseName } from '../parser/parseLine'
import { ExercisesView } from './ExercisesView'

const TODAY = '2026-12-24'
const add = (raw: string, date = TODAY) => {
  const result = parseLine(raw)
  if (!result.ok) throw new Error(result.error)
  return saveEntry(raw, result.entry, { date })
}
const click = (name: string | RegExp) => act(async () => void fireEvent.click(screen.getByRole('button', { name })))
const raws = async () => (await db.entries.toArray()).map((e) => e.raw).sort()

beforeEach(() => {
  window.scrollTo = (() => Promise.resolve()) as unknown as typeof window.scrollTo
})
afterEach(async () => {
  cleanup()
  vi.restoreAllMocks()
  await Promise.all([db.entries.clear(), db.snapshots.clear()])
})

test('átnevezés: a sorban is, a szettek változatlanok, a szerkesztés sem hozza vissza a régit', async () => {
  const before = await add('Húzódzkodás   4x8 +7,5 kg')
  // Régi vagy importált sor, amely ma már nem értelmezhető ugyanígy.
  await db.entries.add({ ...before, id: 'x', raw: 'régi alak' })
  await add('muscle-up 5')
  expect(await renameExercise('huzodzkodas', 'Pull-up')).toBe(2)
  expect(await raws()).toEqual(['Pull-up 4x8 +7,5 kg', 'Pull-up 8,8,8,8 +7,5', 'muscle-up 5'])
  for (const entry of (await db.entries.toArray()).filter((e) => e.type === 'workout' && e.exercise === 'Pull-up')) {
    expect(parseLine(entry.raw)).toMatchObject({ ok: true, entry: { exerciseKey: 'pull up', sets: 'sets' in entry && entry.sets } })
    expect(entry).toMatchObject({ date: before.date, createdAt: before.createdAt })
  }
  const [snapshot] = await getSnapshots()
  expect(snapshot!.reason).toBe('rename')
  await restoreSnapshot(snapshot!.id)
  expect(await raws()).toContain('Húzódzkodás   4x8 +7,5 kg')
})

test('érvénytelen név', () => {
  for (const bad of ['', 'kaja', 'súly', 'lépés', '4x8', 'plank 60', 'x']) expect(toExerciseName(bad), bad).toBeNull()
  expect(toExerciseName(' széles húzódzkodás ')).toBe('Széles húzódzkodás')
})

test('összevonás csak megerősítés után', async () => {
  await add('húzódzkodás 4x8', '2026-12-20')
  await add('huzodzkodás széles 3x5')
  render(<ExercisesView today={TODAY} />)
  await screen.findByRole('button', { name: /^Huzodzkodás széles/ })
  await click(/^Huzodzkodás széles/)
  expect(screen.getByRole('region', { name: 'Egyéni csúcsok' }).textContent).toContain('Legtöbb ismétlés egy nap: 15 ismétlés')
  fireEvent.change(screen.getByLabelText('Vagy vond össze ezzel:'), { target: { value: 'huzodzkodas' } })
  await click('Tovább')
  expect(screen.getByRole('group', { name: 'Megerősítés' }).textContent).toContain('nem választható szét')
  await click('Mégse')
  expect(await raws()).toContain('huzodzkodás széles 3x5')
  fireEvent.change(screen.getByLabelText('Átnevezés vagy összevonás'), { target: { value: 'húzódzkodás' } })
  await click('Tovább')
  await click('Igen, összevonom')
  await screen.findByText('✓ Összevonva: Húzódzkodás')
  await waitFor(() => expect(screen.getByRole('region', { name: 'Előzmények' }).textContent).toContain('4 szett × 8'))
  expect(await raws()).toEqual(['Húzódzkodás 3x5', 'húzódzkodás 4x8'])
})

test('CSV export a megosztás menüvel; a biztonsági mentés idejét nem módosítja', async () => {
  await add('muscle-up 5,4')
  const share = vi.fn(async (_data: ShareData) => {})
  Object.assign(navigator, { canShare: () => true, share })
  render(<ExercisesView today={TODAY} />)
  fireEvent.click(await screen.findByRole('button', { name: 'CSV export' }))
  expect(share).toHaveBeenCalledTimes(1)
  const file = share.mock.calls[0]![0].files![0]!
  expect([file.name.endsWith('.csv'), file.type]).toEqual([true, 'text/csv'])
  await screen.findByText('✓ A CSV-fájl elkészült.')
  expect(await db.meta.count()).toBe(0)
})
