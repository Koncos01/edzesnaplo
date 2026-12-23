// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from './App'
import { db, saveEntry } from './db/db'

const DAY = 24 * 60 * 60 * 1000
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))

beforeEach(() => {
  window.scrollTo = (() => Promise.resolve()) as unknown as typeof window.scrollTo
})
afterEach(async () => {
  cleanup()
  vi.restoreAllMocks()
  await db.entries.clear()
  await db.meta.clear()
})

test('az emlékeztető egy koppintással exportál, utána eltűnik', async () => {
  await saveEntry('súly 78', { type: 'weight', kg: 78 }, { now: new Date(Date.now() - 8 * DAY) })
  const share = vi.fn(async (_data: ShareData) => {})
  Object.assign(navigator, { canShare: () => true, share })
  render(<App />)
  const reminder = await screen.findByRole<HTMLButtonElement>('button', { name: /Exportálás most/ })
  await waitFor(() => expect(reminder.disabled).toBe(false))
  fireEvent.click(reminder)
  expect(share).toHaveBeenCalledTimes(1)
  await screen.findByText('✓ Az export elkészült.')
  await waitFor(() => expect(screen.queryByRole('button', { name: /Exportálás most/ })).toBeNull())
})

test('friss naplónál nincs emlékeztető; a Továbbiak alól nyílik az export', async () => {
  await saveEntry('súly 78', { type: 'weight', kg: 78 })
  render(<App />)
  await screen.findByRole('button', { name: /Testsúly/ })
  expect(screen.queryByRole('button', { name: /Exportálás most/ })).toBeNull()
  fireEvent.change(screen.getByLabelText('Mit rögzítesz?'), { target: { value: 'muscle-up 5' } })
  click('Továbbiak')
  click(/Export és visszatöltés/)
  await screen.findByRole('button', { name: 'Exportálás (1 bejegyzés)' })
  click('‹ Vissza')
  expect(screen.getByRole('button', { name: /Export és visszatöltés/ })).toBeTruthy()
  click('Nap')
  expect(screen.getByLabelText<HTMLInputElement>('Mit rögzítesz?').value).toBe('muscle-up 5')
})
