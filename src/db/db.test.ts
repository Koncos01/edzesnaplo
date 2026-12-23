import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, describe, expect, test } from 'vitest'
import { parseLine } from '../parser/parseLine'
import { DiaryDb, SCHEMA_VERSIONS, deleteEntry, getDay, restoreEntry, saveEntry, updateEntry } from './db'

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
    const saved = await saveEntry(' súly 78,4 ', parsed('súly 78,4'), { now: new Date('2026-12-23T23:05:00Z'), target: first })
    expect(saved).toMatchObject({ type: 'weight', kg: 78.4, date: '2026-12-24', raw: 'súly 78,4' })
    first.close()

    const second = new DiaryDb(NAME)
    expect(await second.entries.toArray()).toEqual([saved])
    second.close()
  })

  test('egy nap bejegyzései, a legfrissebb elöl, korábbi napra is', async () => {
    const target = new DiaryDb(NAME)
    const add = (raw: string, hour: number, date?: string) =>
      saveEntry(raw, parsed(raw), { now: new Date(2026, 11, 24, hour), date, target })
    const first = await add('muscle-up 5', 8)
    const second = await add('súly 78', 9)
    const yesterday = await add('kaja 650 kcal', 10, '2026-12-23')
    expect(await getDay('2026-12-24', target)).toEqual([second, first])
    expect(await getDay('2026-12-23', target)).toEqual([yesterday])
    expect(await getDay('2026-12-22', target)).toEqual([])
    target.close()
  })

  test('szerkesztéskor a régi típus adatai eltűnnek, a dátum módosul, a többi bejegyzés érintetlen', async () => {
    const target = new DiaryDb(NAME)
    const original = await saveEntry('kaja 650 kcal 45f', parsed('kaja 650 kcal 45f'), { date: '2026-12-24', target })
    const other = await saveEntry('súly 78', parsed('súly 78'), { date: '2026-12-24', target })
    await updateEntry(original, 'súly 79', parsed('súly 79'), '2026-12-23', target)
    expect(await getDay('2026-12-23', target)).toEqual([
      { type: 'weight', kg: 79, raw: 'súly 79', date: '2026-12-23', id: original.id, createdAt: original.createdAt },
    ])
    expect(await getDay('2026-12-24', target)).toEqual([other])
    target.close()
  })

  test('a visszavont törlés pontosan ugyanazt állítja vissza', async () => {
    const target = new DiaryDb(NAME)
    const entry = await saveEntry('húzódzkodás 4x8 +10', parsed('húzódzkodás 4x8 +10'), { date: '2026-12-24', target })
    await deleteEntry(entry.id, target)
    expect(await target.entries.count()).toBe(0)
    await restoreEntry(entry, target)
    expect(await target.entries.toArray()).toEqual([entry])
    target.close()
  })
})

describe('az adatbázis változtatása nem törölhet adatot', () => {
  // A már kiadott verziók másolata. Meglévő sort tilos átírni, csak újat szabad hozzáadni.
  const PUBLISHED: { version: number; stores: Record<string, string> }[] = [
    { version: 1, stores: { entries: 'id, date, createdAt' } },
    { version: 2, stores: { meta: 'key' } },
  ]

  test('a kiadott verziók változatlanok', () => {
    expect(SCHEMA_VERSIONS).toEqual(PUBLISHED)
  })

  test('minden új verzió nagyobb számú, és egyik sem töröl táblát', () => {
    SCHEMA_VERSIONS.forEach(({ version, stores }, i) => {
      expect(version).toBeGreaterThan(SCHEMA_VERSIONS[i - 1]?.version ?? 0)
      for (const definition of Object.values(stores)) expect(definition).toEqual(expect.any(String))
    })
  })

  test.each(PUBLISHED)('a(z) $version. verzióban mentett adat a mostani appban is megvan', async ({ version }) => {
    const rows = ['húzódzkodás 4x8 +10', 'kaja 650 kcal 45f', 'súly 78,4'].map((raw, i) => ({
      ...parsed(raw), id: `id-${i}`, date: '2026-12-24', createdAt: i, raw,
    }))
    const old = new Dexie(NAME)
    for (const v of PUBLISHED.filter((p) => p.version <= version)) old.version(v.version).stores(v.stores)
    await old.table('entries').bulkAdd(rows)
    old.close()

    const current = new DiaryDb(NAME)
    expect(await current.entries.orderBy('createdAt').toArray()).toEqual(rows)
    current.close()
  })
})
