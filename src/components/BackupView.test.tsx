// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { createBackup } from '../backup/backup'
import { addMissing, db, deleteEntry, getBackupInfo, saveEntry, setLastExport, updateEntry } from '../db/db'
import { parseLine } from '../parser/parseLine'
import { BackupView } from './BackupView'

const TODAY = '2026-12-24'
const parsed = (raw: string) => {
  const result = parseLine(raw)
  if (!result.ok) throw new Error(result.error)
  return result.entry
}
const add = (raw: string) => saveEntry(raw, parsed(raw), { date: TODAY })
const click = (name: string | RegExp) => act(async () => void fireEvent.click(screen.getByRole('button', { name })))
const choose = (content: string) => {
  // A jsdom File-ból hiányozhat a text(), ezért itt pótoljuk.
  const file = Object.assign(new File([content], 'mentes.json'), { text: async () => content })
  return act(async () => void fireEvent.change(screen.getByLabelText('Mentés kiválasztása'), { target: { files: [file] } }))
}
const mockShare = (share: (data: ShareData) => Promise<void>) =>
  Object.assign(navigator, { canShare: () => true, share: vi.fn(share) })

afterEach(async () => {
  cleanup()
  vi.restoreAllMocks()
  await db.entries.clear()
  await db.meta.clear()
  await db.snapshots.clear()
})

test('export a megosztás menüvel: a menü azonnal nyílik, és eltárolja a dátumot', async () => {
  const { share } = mockShare(async () => {})
  await add('súly 78,4')
  render(<BackupView today={TODAY} />)
  expect(screen.getByText('Utolsó export: még nem volt')).toBeTruthy()
  const button = await screen.findByRole('button', { name: 'Exportálás (1 bejegyzés)' })
  fireEvent.click(button)
  // Várakozás nélkül: az iPhone csak közvetlenül a koppintásból engedi.
  expect(share).toHaveBeenCalledTimes(1)
  const [file] = share.mock.calls[0]![0].files!
  expect(file!.name).toMatch(/^edzesnaplo-\d{4}-\d{2}-\d{2}\.json$/)
  await screen.findByText('✓ Az export elkészült.')
  expect((await getBackupInfo()).lastExportAt).toEqual(expect.any(Number))
})

test('megszakított vagy hibás exportnál nem írja át a dátumot', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  await add('súly 78,4')
  mockShare(async () => { throw new DOMException('', 'AbortError') })
  render(<BackupView today={TODAY} />)
  await screen.findByRole('button', { name: /1 bejegyzés/ })
  await click(/Exportálás/)
  await screen.findByText(/megszakítottad/)
  mockShare(async () => { throw new DOMException('', 'NotAllowedError') })
  await click(/Exportálás/)
  await screen.findByText(/Nem sikerült az export/)
  expect((await getBackupInfo()).lastExportAt).toBeNull()
})

test('import: előbb darabszám, csak a hiányzó kerül be, a meglévő nem változik', async () => {
  const kept = await add('súly 78,4')
  const lost = await add('kaja 650 kcal')
  const { json } = createBackup({ entries: [kept, lost], foods: [] })
  await deleteEntry(lost.id)
  const edited = await updateEntry(kept, 'súly 79', parsed('súly 79'), TODAY)

  render(<BackupView today={TODAY} />)
  await choose(json)
  const section = screen.getByRole('region', { name: 'Importálás' })
  await waitFor(() => expect(section.textContent).toContain('2 bejegyzés van. Bekerül: 1 bejegyzés. Már megvan, ezért kimarad: 1.'))
  expect(await db.entries.count()).toBe(1)

  await click('Importálás')
  await screen.findByText('✓ 1 bejegyzés bekerült.')
  const sorted = (rows: { id: string }[]) => [...rows].sort((a, b) => a.id.localeCompare(b.id))
  expect(sorted(await db.entries.toArray())).toEqual(sorted([edited, lost]))

  await choose(json)
  await waitFor(() => expect(section.textContent).toContain('nincs mit importálni'))
  expect(screen.queryByRole('button', { name: 'Importálás' })).toBeNull()
})

test('hibás fájlnál és a Mégse gombnál semmi sem változik', async () => {
  const entry = await add('súly 78,4')
  const { json } = createBackup({ entries: [{ ...entry, id: 'uj' }], foods: [] })
  render(<BackupView today={TODAY} />)
  await choose(json.replace('78.4', '"sok"'))
  await screen.findByText('A fájl 1. bejegyzése hibás. A naplód nem változott.')
  await choose(json)
  await screen.findByRole('button', { name: 'Importálás' })
  await click('Mégse')
  expect(await db.entries.toArray()).toEqual([entry])
})

test('ha import közben hiba történik, semmi sem kerül be', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const entry = await add('súly 78,4')
  // A második új bejegyzés írása elszáll.
  const failSecond = (_: unknown, row: { id: string }) => {
    if (row.id === 'b') throw new Error('tele a tárhely')
  }
  db.entries.hook('creating', failSecond)
  render(<BackupView today={TODAY} />)
  await choose(createBackup({ entries: [{ ...entry, id: 'a' }, { ...entry, id: 'b' }], foods: [] }).json)
  await screen.findByRole('button', { name: 'Importálás' })
  await click('Importálás')
  await screen.findByText('Nem sikerült az import. A naplód nem változott.')
  db.entries.hook('creating').unsubscribe(failSecond)
  expect(await db.entries.toArray()).toEqual([entry])
  expect(await db.snapshots.count()).toBe(0)
})

test('pillanatkép visszaállítása csak megerősítés után', async () => {
  const entry = await add('súly 78,4')
  await addMissing({ entries: [{ ...entry, id: 'uj' }], foods: [] })
  render(<BackupView today={TODAY} />)
  const section = await screen.findByRole('region', { name: 'Pillanatképek' })
  expect(section.textContent).toContain('1 bejegyzés, import előtt')
  await click('Visszaállítás')
  await waitFor(() => expect(section.textContent).toContain('A mostani 2 bejegyzés helyére ez a 1 kerül'))
  await click('Mégse')
  expect(await db.entries.count()).toBe(2)
  await click('Visszaállítás')
  await click('Igen, visszaállítom')
  await screen.findByText('✓ Visszaállítva: 1 bejegyzés.')
  expect(await db.entries.toArray()).toEqual([entry])
})

test('7 nap után emlékeztet', async () => {
  await add('súly 78,4')
  await setLastExport(new Date(2026, 11, 17, 12).getTime())
  render(<BackupView today={TODAY} />)
  expect(await screen.findByText(/Ideje exportálni/)).toBeTruthy()
  expect(screen.getByText('Utolsó export: 2026. dec. 17., csütörtök')).toBeTruthy()
})
