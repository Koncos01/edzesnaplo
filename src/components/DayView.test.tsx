// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { db, saveEntry } from '../db/db'
import { parseLine } from '../parser/parseLine'
import { DayView } from './DayView'

const TODAY = '2026-12-24'
let tick = 0
const add = (raw: string, date = TODAY) => {
  const result = parseLine(raw)
  if (!result.ok) throw new Error(result.error)
  return saveEntry(raw, result.entry, { date, now: new Date(2026, 11, 24, 12, tick++) })
}
const click = (name: string | RegExp) => act(async () => void fireEvent.click(screen.getByRole('button', { name })))
const list = () => screen.getAllByRole('listitem').map((li) => li.textContent)

beforeEach(() => {
  // Az újabb böngészőkben a scrollTo Promise-t ad vissza; ettől korábban összeomlott a szerkesztő.
  window.scrollTo = (() => Promise.resolve()) as unknown as typeof window.scrollTo
})
afterEach(async () => {
  cleanup()
  vi.restoreAllMocks()
  await db.entries.clear()
})

test('lapozás: a jövőbe nem enged, a tegnapi nap összege látszik', async () => {
  await add('kaja 650 kcal 45f', '2026-12-23')
  await add('kaja 350 kcal', '2026-12-23')
  render(<DayView today={TODAY} />)
  await screen.findByText('Nincs rögzített étel.')
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Következő nap' }).disabled).toBe(true)
  await click('Előző nap')
  expect(screen.getByText('Tegnap')).toBeTruthy()
  await waitFor(() => expect(screen.getByRole('region', { name: 'Napi összeg' }).textContent).toBe(
    'kcal1000Fehérje45 gSzénhidrát–Zsír–Nem teljes: fehérje (1 ételnél hiányzik)',
  ))
  await click('Következő nap')
  expect(screen.getByText('Ma')).toBeTruthy()
})

test('korábbi napra rögzített bejegyzés arra a napra kerül', async () => {
  render(<DayView today={TODAY} />)
  await click('Előző nap')
  await click('Előző nap')
  fireEvent.change(screen.getByLabelText(/Mit rögzítesz/), { target: { value: 'súly 78,4' } })
  await click('Mentés')
  await waitFor(() => expect(list()).toEqual(['Testsúly: 78,4 kg']))
  expect((await db.entries.toArray())[0]!.date).toBe('2026-12-22')
})

test('szerkesztés: hibás sor nem menthető, új dátumnál a másik napra ugrik', async () => {
  const original = await add('kaja 650 kcal')
  render(<DayView today={TODAY} />)
  fireEvent.click(await screen.findByRole('button', { name: /Kaja/ }))
  const input = screen.getByLabelText<HTMLInputElement>('Bejegyzés szerkesztése')
  expect(input.value).toBe('kaja 650 kcal')
  const saveButton = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Mentés' })
  fireEvent.change(input, { target: { value: 'kaja 650' } })
  expect(saveButton().disabled).toBe(true)
  fireEvent.change(input, { target: { value: 'kaja 700 kcal' } })
  for (const bad of ['', '2026-12-25']) {
    fireEvent.change(screen.getByLabelText('Dátum'), { target: { value: bad } })
    expect(saveButton().disabled).toBe(true)
  }
  fireEvent.change(screen.getByLabelText('Dátum'), { target: { value: '2026-12-23' } })
  await click('Mentés')
  await screen.findByText('Tegnap')
  await waitFor(() => expect(list()[0]).toContain('700 kcal'))
  expect(await db.entries.toArray()).toMatchObject([{ id: original.id, date: '2026-12-23', kcal: 700 }])
})

test('a Mégse nem módosít semmit, és a félbehagyott új sor is megmarad', async () => {
  const original = await add('súly 78')
  render(<DayView today={TODAY} />)
  fireEvent.change(screen.getByLabelText('Mit rögzítesz?'), { target: { value: 'muscle-up 5' } })
  fireEvent.click(await screen.findByRole('button', { name: /Testsúly/ }))
  fireEvent.change(screen.getByLabelText('Bejegyzés szerkesztése'), { target: { value: 'súly 99' } })
  await click('Mégse')
  expect(await db.entries.toArray()).toEqual([original])
  expect(screen.getByLabelText<HTMLInputElement>('Mit rögzítesz?').value).toBe('muscle-up 5')
})

test('törlés után az összeg frissül, a Visszavonás pedig visszaállít', async () => {
  const original = await add('kaja 650 kcal')
  render(<DayView today={TODAY} />)
  fireEvent.click(await screen.findByRole('button', { name: /Kaja/ }))
  await click('Törlés')
  await screen.findByText('Nincs rögzített étel.')
  expect(await db.entries.count()).toBe(0)
  await click('Visszavonás')
  await waitFor(() => expect(list()).toHaveLength(1))
  expect(await db.entries.toArray()).toEqual([original])
  expect(screen.queryByRole('button', { name: 'Visszavonás' })).toBeNull()
})

test('sikertelen törlésnél szól, és a bejegyzés megmarad', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  await add('súly 78')
  render(<DayView today={TODAY} />)
  fireEvent.click(await screen.findByRole('button', { name: /Testsúly/ }))
  vi.spyOn(db.entries, 'delete').mockRejectedValueOnce(new Error('hiba'))
  await click('Törlés')
  expect(await screen.findByText(/Nem sikerült törölni/)).toBeTruthy()
  expect(await db.entries.count()).toBe(1)
})

test('éjfél után a mai nap magától továbblép', async () => {
  await add('súly 78')
  const { rerender } = render(<DayView today={TODAY} />)
  await waitFor(() => expect(list()).toHaveLength(1))
  rerender(<DayView today="2026-12-25" />)
  expect(await screen.findByText('Ezen a napon még nincs bejegyzés.')).toBeTruthy()
})
