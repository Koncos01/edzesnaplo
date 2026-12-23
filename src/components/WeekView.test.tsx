// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { db, saveEntry } from '../db/db'
import { parseLine } from '../parser/parseLine'
import { WeekView } from './WeekView'

const add = async (date: string, raw: string) => {
  const result = parseLine(raw)
  if (!result.ok) throw new Error(result.error)
  await saveEntry(raw, result.entry, { date })
}
const region = async (name: string) => (await screen.findByRole('region', { name })).textContent

afterEach(async () => {
  cleanup()
  await db.entries.clear()
})

test('félkész hét jelzése, átlagok, gyakorlatok és lapozás', async () => {
  await add('2026-12-14', 'kaja 2000 kcal 100f')
  await add('2026-12-15', 'húzódzkodás 4x8')
  await add('2026-12-21', 'kaja 600 kcal 50f')
  await add('2026-12-22', 'kaja 800 kcal 71f')
  await add('2026-12-23', 'húzódzkodás 5x8 +10')
  render(<WeekView today="2026-12-23" />)

  expect(await region('Félkész hét')).toContain('még nem teljes')
  expect(await region('Félkész hét')).toContain('H–Sze')
  const averages = await region('Heti átlagok')
  expect(averages).toContain('Kalória: 700 kcal 2 nap alapján')
  expect(averages).toContain('Előző hét: 2000 kcal, 1 nap alapján (−1300 kcal)')
  expect(averages).toContain('Fehérje: 61 g 2 nap alapján')
  expect(averages).toContain('Testsúly: – nincs adat')
  const pullUps = await region('Húzódzkodás')
  expect(pullUps).toContain('Összesen: 40 ismétlésElőző hét: 32 ismétlés (+8 ismétlés)')
  expect(pullUps).toContain('Legnehezebb: 8 ismétlés, +10 kg')
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Következő hét' }).disabled).toBe(true)

  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Előző hét' })))
  expect(screen.getByText('Múlt hét')).toBeTruthy()
  expect(await region('Heti átlagok')).toContain('Kalória: 2000 kcal 1 nap alapján')
  expect(screen.queryByRole('region', { name: 'Félkész hét' })).toBeNull()
})
