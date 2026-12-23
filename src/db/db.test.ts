import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, describe, expect, test } from 'vitest'
import { parseLine } from '../parser/parseLine'
import {
  DiaryDb, SCHEMA_VERSIONS, addMissing, deleteEntry, getDay, getFoodUsage, getOwnFoods, getRecentLines, getSnapshots, removeFood,
  resetFood, restoreEntry, restoreSnapshot, saveEntry, saveFood, updateEntry,
} from './db'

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

describe('pillanatkép', () => {
  const add = (target: DiaryDb, raw: string) => saveEntry(raw, parsed(raw), { target })
  const byId = (rows: { id: string }[]) => [...rows].sort((a, b) => a.id.localeCompare(b.id))

  test('import előtt készül, és pontosan visszaállítja a korábbi állapotot', async () => {
    const target = new DiaryDb(NAME)
    const before = [await add(target, 'súly 78,4'), await add(target, 'kaja 650 kcal')]
    await addMissing({ entries: [{ ...before[0]!, id: 'uj' }], foods: [] }, target)
    const [snapshot] = await getSnapshots(target)
    expect(snapshot!.reason).toBe('import')
    expect(byId(snapshot!.entries)).toEqual(byId(before))

    expect(await restoreSnapshot(snapshot!.id, target)).toBe(2)
    expect(byId(await target.entries.toArray())).toEqual(byId(before))

    // Maga a visszaállítás is visszavonható.
    const [undo] = await getSnapshots(target)
    expect(undo).toMatchObject({ reason: 'restore' })
    await restoreSnapshot(undo!.id, target)
    expect(await target.entries.count()).toBe(3)
    target.close()
  })

  test('ha nincs mit importálni vagy üres a napló, nem készül', async () => {
    const target = new DiaryDb(NAME)
    const entry = await add(target, 'súly 78')
    await addMissing({ entries: [entry], foods: [] }, target)
    await target.entries.clear()
    await addMissing({ entries: [entry], foods: [] }, target)
    expect(await getSnapshots(target)).toEqual([])
    target.close()
  })

  test('az utolsó 5 marad meg, a legrégebbi is visszaállítható', async () => {
    const target = new DiaryDb(NAME)
    const entry = await add(target, 'súly 78')
    for (let i = 1; i <= 7; i++) await addMissing({ entries: [{ ...entry, id: `uj-${i}` }], foods: [] }, target)
    const snapshots = await getSnapshots(target)
    expect(snapshots.map((s) => s.entries.length)).toEqual([7, 6, 5, 4, 3])
    await restoreSnapshot(snapshots.at(-1)!.id, target)
    expect(await target.entries.count()).toBe(3)
    expect((await getSnapshots(target))[0]!.entries).toHaveLength(8)
    target.close()
  })

  test('hibás visszaállításnál semmi sem változik', async () => {
    const target = new DiaryDb(NAME)
    const entry = await add(target, 'súly 78')
    await expect(restoreSnapshot(99, target)).rejects.toThrow()
    // Az azonos azonosító miatt a visszaírás közben száll el, már a törlés után.
    const id = await target.snapshots.add({ createdAt: 1, reason: 'import', entries: [entry, entry] })
    await expect(restoreSnapshot(id, target)).rejects.toThrow()
    expect(await target.entries.toArray()).toEqual([entry])
    expect(await getSnapshots(target)).toHaveLength(1)
    target.close()
  })
})

describe('az adatbázis változtatása nem törölhet adatot', () => {
  // A már kiadott verziók másolata. Meglévő sort tilos átírni, csak újat szabad hozzáadni.
  const PUBLISHED: { version: number; stores: Record<string, string> }[] = [
    { version: 1, stores: { entries: 'id, date, createdAt' } },
    { version: 2, stores: { meta: 'key' } },
    { version: 3, stores: { snapshots: '++id' } },
    { version: 4, stores: { foods: 'id' } },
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

describe('saját ételek', () => {
  const builtIn = { id: 'alap:vaj', name: 'vaj', kcal: 717, protein: 0.9, carbs: 0.1, fat: 81 }
  const mine = { ...builtIn, id: 'sajat:1', name: 'saját vaj' }

  test('az étel módosítása és törlése nem írja át a régi bejegyzést', async () => {
    const target = new DiaryDb(NAME)
    await saveFood(mine, target)
    const result = parseLine('kaja saját vaj 10g', () => [mine])
    if (!result.ok) throw new Error(result.error)
    const entry = await saveEntry('kaja saját vaj 10g', result.entry, { target })
    await saveFood({ ...mine, kcal: 1 }, target)
    await removeFood(mine, target)
    expect(await target.entries.toArray()).toEqual([entry])
    expect(entry).toMatchObject({ kcal: 72, items: [{ foodId: 'sajat:1' }] })
    expect(await getFoodUsage(target)).toEqual(new Map([['sajat:1', entry.createdAt]]))
    target.close()
  })

  test('a törlés visszavonható; beépítettnél csak elrejtés', async () => {
    const target = new DiaryDb(NAME)
    const saved = await saveFood(mine, target)
    await resetFood(mine.id, await removeFood(mine, target), target)
    expect(await getOwnFoods(target)).toEqual([saved])
    const before = await removeFood(builtIn, target)
    expect(await target.foods.get(builtIn.id)).toMatchObject({ hidden: true })
    await resetFood(builtIn.id, before, target)
    expect(await target.foods.get(builtIn.id)).toBeUndefined()
    target.close()
  })

  test('import nem ír felül ételt; a pillanatkép az ételeket is visszaállítja', async () => {
    const target = new DiaryDb(NAME)
    const saved = await saveFood(mine, target)
    const added = await addMissing({ entries: [], foods: [{ ...saved, kcal: 1 }, { ...saved, id: 'sajat:2' }] }, target)
    expect(added.foods.map((f) => f.id)).toEqual(['sajat:2'])
    expect(await target.foods.get('sajat:1')).toEqual(saved)
    const [snapshot] = await getSnapshots(target)
    await restoreSnapshot(snapshot!.id, target)
    expect(await getOwnFoods(target)).toEqual([saved])
    target.close()
  })

  test('a régi, ételek nélküli pillanatkép visszaállítása nem törli az ételeket', async () => {
    const target = new DiaryDb(NAME)
    const saved = await saveFood(mine, target)
    const id = await target.snapshots.add({ createdAt: 1, reason: 'import', entries: [] })
    await restoreSnapshot(id, target)
    expect(await getOwnFoods(target)).toEqual([saved])
    target.close()
  })
})

describe('lépésszám: naponta egy', () => {
  const steps = (target: DiaryDb, count: number, date: string) =>
    saveEntry(`lépés ${count}`, { type: 'steps', count }, { date, target })
  const counts = async (target: DiaryDb) =>
    (await target.entries.orderBy('date').toArray()).map((e) => [e.date, e.type === 'steps' && e.count])

  test('az új az aznapi helyére lép, más nap és más bejegyzés marad', async () => {
    const target = new DiaryDb(NAME)
    await steps(target, 1000, '2026-12-23')
    await steps(target, 2000, '2026-12-24')
    await saveEntry('súly 78', parsed('súly 78'), { date: '2026-12-25', target })
    await steps(target, 3000, '2026-12-24')
    expect(await counts(target)).toEqual([['2026-12-23', 1000], ['2026-12-24', 3000], ['2026-12-25', false]])
    target.close()
  })

  test('áthelyezéskor és visszavonáskor is egy marad', async () => {
    const target = new DiaryDb(NAME)
    const first = await steps(target, 1000, '2026-12-23')
    const second = await steps(target, 2000, '2026-12-24')
    await updateEntry(second, second.raw, second, '2026-12-23', target)
    expect(await counts(target)).toEqual([['2026-12-23', 2000]])
    await restoreEntry(first, target)
    expect(await counts(target)).toEqual([['2026-12-23', 1000]])
    target.close()
  })

  test('import a meglévő napi értéket nem cseréli le', async () => {
    const target = new DiaryDb(NAME)
    const kept = await steps(target, 1000, '2026-12-23')
    const added = await addMissing({ entries: [
      { ...kept, id: 'a', type: 'steps', count: 5 }, { ...kept, id: 'b', date: '2026-12-22' }, { ...kept, id: 'c', date: '2026-12-22' },
    ], foods: [] }, target)
    expect(added.entries.map((e) => e.id)).toEqual(['b'])
    expect(await target.entries.count()).toBe(2)
    target.close()
  })
})

test('korábbi sorok: ismétlés nélkül, a legfrissebb elöl, testsúly és lépésszám nélkül', async () => {
  const target = new DiaryDb(NAME)
  let hour = 0
  for (const raw of ['Muscle-up 5', 'kaja 650 kcal', 'súly 78', 'lépés 900', 'muscle-up  5']) {
    await saveEntry(raw, parsed(raw), { now: new Date(2026, 11, 24, ++hour), target })
  }
  expect(await getRecentLines(target)).toEqual(['muscle-up  5', 'kaja 650 kcal'])
  target.close()
})
