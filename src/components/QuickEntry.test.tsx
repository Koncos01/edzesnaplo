// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import type { Entry } from '../db/db'
import { createFoodIndex } from '../foods/foodIndex'
import type { ParsedEntry } from '../parser/parseLine'
import { QuickEntry } from './QuickEntry'

const foods = createFoodIndex([])

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const toEntry = (raw: string, parsed: ParsedEntry): Entry => ({
  ...parsed, raw, id: raw, date: '2026-12-24', createdAt: 1,
})
const okSave = () => vi.fn(async (raw: string, parsed: ParsedEntry) => toEntry(raw, parsed))

async function setup(save = okSave()) {
  render(<QuickEntry save={save} foods={foods} />)
  const input = screen.getByLabelText<HTMLInputElement>('Mit rögzítesz?')
  const button = screen.getByRole<HTMLButtonElement>('button', { name: 'Mentés' })
  const type = (value: string) => fireEvent.change(input, { target: { value } })
  return { save, input, button, type }
}

test('üres mezőnél nincs hibaüzenet, és nem lehet menteni', async () => {
  const { button } = await setup()
  expect(button.disabled).toBe(true)
  expect(document.querySelector('#quick-entry-preview')!.textContent).toBe('')
})

test('gépelés közben előnézet vagy hibaüzenet látszik', async () => {
  const { button, type } = await setup()
  type('húzódzkodás 4x8 +10')
  expect(document.querySelector('#quick-entry-preview')!.textContent).toBe('Húzódzkodás: 4 szett × 8 ismétlés, +10 kg')
  expect(button.disabled).toBe(false)
  type('húzódzkodás 3x8 2x6')
  expect(document.querySelector('#quick-entry-preview')!.textContent).toContain('8,8,8,6,6')
  expect(button.disabled).toBe(true)
})

test('hibás sort Enterrel sem ment', async () => {
  const { save, input, type } = await setup()
  type('asdf')
  await act(async () => void fireEvent.submit(input.form!))
  expect(save).not.toHaveBeenCalled()
})

test('mentés után visszajelzés, üres mező és az utolsó bejegyzés', async () => {
  const { save, input, button, type } = await setup()
  type('súly 78,4')
  fireEvent.click(button)
  await screen.findByText('✓ Elmentve')
  expect(save).toHaveBeenCalledTimes(1)
  expect(input.value).toBe('')
  expect(button.disabled).toBe(true)
  expect(document.querySelector('#quick-entry-preview')!.textContent).toBe('✓ ElmentveTestsúly: 78,4 kg')
  type('s')
  expect(screen.queryByText('✓ Elmentve')).toBeNull()
})

test('sikertelen mentésnél a szöveg megmarad, és újra lehet próbálni', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const save = okSave()
  save.mockRejectedValueOnce(new Error('tele a tárhely'))
  const { input, button, type } = await setup(save)
  type('súly 78,4')
  fireEvent.click(button)
  await screen.findByText(/Nem sikerült menteni/)
  expect(input.value).toBe('súly 78,4')
  fireEvent.click(button)
  await screen.findByText('✓ Elmentve')
  expect(screen.queryByText(/Nem sikerült menteni/)).toBeNull()
})

test('dupla küldés mentés közben és közvetlenül utána sem ment kétszer', async () => {
  let finish = () => {}
  const save = okSave()
  save.mockImplementation((raw, parsed) => new Promise((resolve) => { finish = () => resolve(toEntry(raw, parsed)) }))
  const { input, type } = await setup(save)
  type('súly 78,4')
  await act(async () => {
    fireEvent.submit(input.form!)
    fireEvent.submit(input.form!)
  })
  expect(save).toHaveBeenCalledTimes(1)
  await act(async () => {
    finish()
    // Az újrarajzolás előtt érkező koppintások.
    for (let i = 0; i < 10; i++) {
      await Promise.resolve()
      input.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    }
  })
  expect(save).toHaveBeenCalledTimes(1)
})

test('a mentés közben beírt új szöveg nem vész el', async () => {
  let finish = () => {}
  const save = okSave()
  save.mockImplementation((raw, parsed) => new Promise((resolve) => { finish = () => resolve(toEntry(raw, parsed)) }))
  const { input, type } = await setup(save)
  type('súly 78,4')
  await act(async () => void fireEvent.submit(input.form!))
  type('muscle-up 5')
  await act(async () => finish())
  expect(input.value).toBe('muscle-up 5')
})

test('korábbi napnál kiírja, melyik napra kerül', () => {
  render(<QuickEntry save={okSave()} pastDate="2026-12-22" foods={foods} />)
  expect(screen.getByLabelText('Mit rögzítesz? 2026. dec. 22., kedd')).toBeTruthy()
})

test('az iPhone automatikus javítása ki van kapcsolva', async () => {
  const { input } = await setup()
  expect(input.getAttribute('autocorrect')).toBe('off')
  expect(input.getAttribute('autocapitalize')).toBe('none')
  expect(input.getAttribute('autocomplete')).toBe('off')
  expect(input.getAttribute('spellcheck')).toBe('false')
})

test('lépésszámnál jelzi, ha aznapra már van', async () => {
  render(<QuickEntry save={okSave()} foods={foods} currentSteps={5000} />)
  fireEvent.change(screen.getByLabelText('Mit rögzítesz?'), { target: { value: 'lépés 8432' } })
  expect(screen.getByText(/Erre a napra már van: 5000 lépés/)).toBeTruthy()
})

test('a Beillesztés a vágólapról tölti ki a mezőt, hibánál üzen', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const readText = vi.fn(async () => ' lépés 8432\n')
  Object.assign(navigator, { clipboard: { readText } })
  const { input } = await setup()
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Beillesztés' })))
  expect(input.value).toBe('lépés 8432')
  readText.mockRejectedValueOnce(new Error('tiltva'))
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Beillesztés' })))
  expect(screen.getByText(/Nem sikerült beilleszteni/)).toBeTruthy()
  expect(input.value).toBe('lépés 8432')
})

test('a javaslat a mezőbe kerül szerkeszthetően, és nem ment magától', async () => {
  const save = okSave()
  render(<QuickEntry save={save} foods={foods} recentLines={['húzódzkodás 4x8 +10']} />)
  const input = screen.getByLabelText<HTMLInputElement>('Mit rögzítesz?')
  expect(screen.queryByRole('list', { name: 'Javaslatok' })).toBeNull()
  fireEvent.focus(input)
  fireEvent.click(screen.getByRole('button', { name: 'húzódzkodás 4x8 +10' }))
  expect(input.value).toBe('húzódzkodás 4x8 +10')
  expect(document.activeElement).toBe(input)
  expect(save).not.toHaveBeenCalled()
  expect(screen.queryByRole('list', { name: 'Javaslatok' })).toBeNull()
})
