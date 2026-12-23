// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { createBackup, readBackup } from '../backup/backup'
import { addMissing, db, getDiaryData, getGoals, saveEntry, setGoals } from '../db/db'
import { DayView } from './DayView'
import { GoalsView } from './GoalsView'
import { WeekView } from './WeekView'

const TODAY = '2026-12-24'
const food = { type: 'food', kcal: 1850, protein: 90, carbs: null, fat: null } as const
afterEach(async () => {
  cleanup()
  await Promise.all([db.entries.clear(), db.meta.clear(), db.snapshots.clear()])
})

test('a célok mentése és törlése; hibás érték nem menthető', async () => {
  render(<GoalsView />)
  const kcal = await screen.findByLabelText('Napi kalória (kcal)')
  const save = screen.getByRole<HTMLButtonElement>('button', { name: 'Mentés' })
  fireEvent.change(kcal, { target: { value: 'sok' } })
  expect(save.disabled).toBe(true)
  fireEvent.change(kcal, { target: { value: '2500' } })
  await act(async () => void fireEvent.click(save))
  await screen.findByText('✓ Elmentve')
  expect(await getGoals()).toEqual({ kcal: 2500 })
  fireEvent.change(kcal, { target: { value: '' } })
  await act(async () => void fireEvent.click(save))
  await waitFor(async () => expect(await getGoals()).toEqual({}))
})

test('a napi nézet csak a megadott célt mutatja', async () => {
  await saveEntry('kaja 1850 kcal 90f', food, { date: TODAY })
  await setGoals({ kcal: 2500 })
  render(<DayView today={TODAY} />)
  await screen.findByText(', még 650 kcal')
  expect(screen.queryByText(/Fehérje: cél/)).toBeNull()
  await act(() => setGoals({ kcal: 1800, protein: 90 }))
  await screen.findByText(', 50 kcal a cél fölött')
  await screen.findByText(', megvan')
})

test('a célok exportálhatók; import a meglévő célt nem írja felül', async () => {
  await setGoals({ kcal: 2500, protein: 160 })
  const backup = readBackup(createBackup(await getDiaryData()).json)
  if (!backup.ok) throw new Error(backup.error)
  await setGoals({ kcal: 2000 })
  await addMissing(backup.data)
  expect(await getGoals()).toEqual({ kcal: 2000, protein: 160 })
  expect(readBackup(JSON.stringify({ app: 'edzesnaplo', formatVersion: 2, entries: [], foods: [], goals: { kcal: -1 } })).ok).toBe(false)
})

test('grafikon: hiányzó adatnál üres, koppintásra az adott hét értéke látszik', async () => {
  await saveEntry('a', food, { date: '2026-12-08' })
  await saveEntry('b', { ...food, kcal: 2100 }, { date: '2026-12-15' })
  render(<WeekView today={TODAY} />)
  fireEvent.click(screen.getByRole('button', { name: '12 hét grafikon' }))
  const chart = await screen.findByRole('region', { name: 'Kalória, 12 hét' })
  expect(chart.querySelectorAll('.chart-bar')).toHaveLength(2)
  expect(chart.querySelector('.chart-readout')!.textContent).toContain('2100 kcal')
  fireEvent.click(chart.querySelectorAll('rect')[9]!)
  expect(chart.querySelector('.chart-readout')!.textContent).toContain('1850 kcal')
  fireEvent.click(chart.querySelectorAll('rect')[3]!)
  expect(chart.querySelector('.chart-readout')!.textContent).toContain('nincs adat')
  expect((await screen.findByRole('region', { name: 'Testsúly, 12 hét' })).textContent).toContain('nincs adat')
})
