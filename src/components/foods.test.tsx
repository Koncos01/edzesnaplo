// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { db, saveFood } from '../db/db'
import { DayView } from './DayView'
import { FoodsView } from './FoodsView'

const TODAY = '2026-12-24'
const click = (name: string | RegExp) => act(async () => void fireEvent.click(screen.getByRole('button', { name })))
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const lineInput = () => screen.getByLabelText<HTMLInputElement>(/Mit rögzítesz/)

beforeEach(() => {
  window.scrollTo = (() => Promise.resolve()) as unknown as typeof window.scrollTo
})
afterEach(async () => {
  cleanup()
  vi.restoreAllMocks()
  await Promise.all([db.entries.clear(), db.foods.clear()])
})

test('több találatnál választani kell, a mennyiség megmarad', async () => {
  render(<DayView today={TODAY} />)
  type(/Mit rögzítesz/, 'kaja csirkemell 200g')
  expect(screen.getByText('Több étel is illik rá. Melyik volt?')).toBeTruthy()
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Mentés' }).disabled).toBe(true)
  await click(/^csirkemell, sült/)
  expect(lineInput().value).toBe('kaja csirkemell, sült 200 g')
  await click('Mentés')
  await waitFor(async () => expect(await db.entries.count()).toBe(1))
  expect((await db.entries.toArray())[0]).toMatchObject({ kcal: 330, protein: 62, items: [{ foodId: 'alap:csirkemell-sult' }] })
})

test('ismeretlen étel felvétele után vissza a félbehagyott sorhoz', async () => {
  render(<DayView today={TODAY} />)
  type(/Mit rögzítesz/, 'kaja Nagyi lepénye 150 g')
  await click('Felvétel: Nagyi lepénye')
  expect(screen.getByLabelText<HTMLInputElement>('Új étel neve').value).toBe('Nagyi lepénye')
  const form = within(screen.getByRole('form', { name: 'Új étel' }))
  const save = form.getByRole<HTMLButtonElement>('button', { name: 'Mentés' })
  expect(save.disabled).toBe(true)
  type('Kalória (kcal)', '240')
  type('Fehérje (g)', '7,5')
  await act(async () => void fireEvent.click(save))
  await waitFor(() => expect(lineInput().value).toBe('kaja Nagyi lepénye 150 g'))
  await screen.findByText(/360 kcal, 11,3 g fehérje/)
  expect((await db.foods.toArray())[0]).toMatchObject({ name: 'Nagyi lepénye', kcal: 240, protein: 7.5, carbs: null })
})

test('szerkesztésnél csak a dátum változtatása nem számolja újra a mentett értéket', async () => {
  render(<DayView today={TODAY} />)
  type(/Mit rögzítesz/, 'kaja csirkemell, sült 200g')
  await click('Mentés')
  const food = (await db.entries.toArray())[0]!
  await act(async () => void (await saveFood({ id: 'alap:csirkemell-sult', name: 'csirkemell, sült', kcal: 200, protein: 30, carbs: 0, fat: 8 })))
  fireEvent.click(await screen.findByRole('button', { name: /^Csirkemell, sült 200 g/ }))
  type('Dátum', '2026-12-23')
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Mentés' })))
  await waitFor(async () => expect((await db.entries.toArray())[0]).toEqual({ ...food, date: '2026-12-23' }))
})

test('Ételek oldal: keresés, javítás, törlés és visszavonás', async () => {
  render(<FoodsView />)
  type(/^Ételek \(/, 'csirkemell sult')
  await click(/^csirkemell, sült/)
  type('Kalória (kcal)', '170')
  await click('Mentés')
  const row = await screen.findByRole('button', { name: /^csirkemell, sült.*javítva/ })
  expect(row.textContent).toContain('170 kcal')
  await act(async () => void fireEvent.click(row))
  await click('Törlés')
  await screen.findByText('Törölve: csirkemell, sült')
  await waitFor(() => expect(screen.queryByRole('button', { name: /^csirkemell, sült/ })).toBeNull())
  await click('Visszavonás')
  expect((await screen.findByRole('button', { name: /^csirkemell, sült/ })).textContent).toContain('170 kcal')
})

test('ételfelvétel: hibás és foglalt adat nem menthető, a gyanús figyelmeztet', async () => {
  render(<FoodsView />)
  await click('Új étel felvétele')
  const button = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Mentés' })
  type('Új étel neve', 'TEJCSOKI')
  type('Kalória (kcal)', '100')
  expect(screen.getByText(/Ilyen nevű étel már van/)).toBeTruthy()
  type('Új étel neve', 'próba')
  type('Kalória (kcal)', '10 vagy 20')
  expect(screen.getByText(/számot írj/)).toBeTruthy()
  type('Kalória (kcal)', '100')
  type('Fehérje (g)', '50')
  type('Szénhidrát (g)', '40')
  type('Zsír (g)', '20')
  expect(button().disabled).toBe(true)
  type('Zsír (g)', '5')
  expect(screen.getByText(/kb\. 405 kcal jönne ki/)).toBeTruthy()
  expect(button().disabled).toBe(false)
})
