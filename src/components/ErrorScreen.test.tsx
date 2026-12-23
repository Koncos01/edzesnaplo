// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useEffect } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { db, saveEntry } from '../db/db'
import { ErrorBoundary } from './ErrorBoundary'
import { ErrorScreen } from './ErrorScreen'

beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => {}))
afterEach(async () => {
  cleanup()
  vi.restoreAllMocks()
  await db.entries.clear()
})

const Broken = () => {
  throw new Error('teszt')
}
const BrokenEffect = () => {
  useEffect(() => {
    throw new Error('teszt')
  }, [])
  return <p>tartalom</p>
}

test.each([['kirajzoláskor', Broken], ['betöltés után', BrokenEffect]])(
  'összeomlás (%s): üzenet jelenik meg, és az export működik',
  async (_, Screen) => {
    await saveEntry('súly 78', { type: 'weight', kg: 78 })
    const share = vi.fn(async (_data: ShareData) => {})
    Object.assign(navigator, { canShare: () => true, share })
    render(<ErrorBoundary fallback={<ErrorScreen />}><Screen /></ErrorBoundary>)
    expect(screen.getByText('Hiba történt')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Újratöltés' })).toBeTruthy()
    fireEvent.click(await screen.findByRole('button', { name: 'Exportálás (1 bejegyzés)' }))
    expect(share).toHaveBeenCalledTimes(1)
    await screen.findByText('✓ Az export elkészült.')
  },
)

test('hiba nélkül a rendes tartalom látszik', () => {
  render(<ErrorBoundary fallback={<ErrorScreen />}><p>tartalom</p></ErrorBoundary>)
  expect(screen.getByText('tartalom')).toBeTruthy()
  expect(screen.queryByText('Hiba történt')).toBeNull()
})
