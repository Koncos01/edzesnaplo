import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, describe, expect, test } from 'vitest'
import { parseLine } from '../parser/parseLine'
import { DiaryDb, SCHEMA_VERSIONS, getLastEntry, saveEntry } from './db'

const NAME = 'teszt'
afterEach(() => Dexie.delete(NAME))

const parsed = (line: string) => {
  const result = parseLine(line)
  if (!result.ok) throw new Error(result.error)
  return result.entry
}

describe('mentés', () => {
  test('bezárás és újranyitás után is megvan, helyi dátummal', async () => {
    const first = new DiaryDb(NAME)
    const saved = await saveEntry(' súly 78,4 ', parsed('súly 78,4'), new Date('2026-12-23T23:05:00Z'), first)
    expect(saved).toMatchObject({ type: 'weight', kg: 78.4, date: '2026-12-24', raw: 'súly 78,4' })
    first.close()

    const second = new DiaryDb(NAME)
    expect(await second.entries.toArray()).toEqual([saved])
    second.close()
  })

  test('az utoljára mentett bejegyzést adja vissza', async () => {
    const target = new DiaryDb(NAME)
    expect(await getLastEntry(target)).toBeUndefined()
    await saveEntry('muscle-up 5', parsed('muscle-up 5'), new Date(2026, 11, 24, 8), target)
    const last = await saveEntry('súly 78', parsed('súly 78'), new Date(2026, 11, 24, 9), target)
    expect(await getLastEntry(target)).toEqual(last)
    target.close()
  })
})

describe('az adatbázis változtatása nem törölhet adatot', () => {
  // A már kiadott verziók másolata. Meglévő sort tilos átírni, csak újat szabad hozzáadni.
  const PUBLISHED = [{ version: 1, stores: { entries: 'id, date, createdAt' } }]

  test('a kiadott verziók változatlanok', () => {
    expect(SCHEMA_VERSIONS).toEqual(PUBLISHED)
  })

  test('minden új verzió nagyobb számú, és egyik sem töröl táblát', () => {
    SCHEMA_VERSIONS.forEach(({ version, stores }, i) => {
      expect(version).toBeGreaterThan(SCHEMA_VERSIONS[i - 1]?.version ?? 0)
      for (const definition of Object.values(stores)) expect(definition).toEqual(expect.any(String))
    })
  })

  test.each(PUBLISHED)('a(z) $version. verzióban mentett adat a mostani appban is megvan', async ({ version, stores }) => {
    const rows = ['húzódzkodás 4x8 +10', 'kaja 650 kcal 45f', 'súly 78,4'].map((raw, i) => ({
      ...parsed(raw), id: `id-${i}`, date: '2026-12-24', createdAt: i, raw,
    }))
    const old = new Dexie(NAME)
    old.version(version).stores(stores)
    await old.table('entries').bulkAdd(rows)
    old.close()

    const current = new DiaryDb(NAME)
    expect(await current.entries.orderBy('createdAt').toArray()).toEqual(rows)
    current.close()
  })
})
