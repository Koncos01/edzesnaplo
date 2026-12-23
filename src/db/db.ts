import Dexie, { type Table } from 'dexie'
import { toLocalDate } from '../date'
import { type Food, type OwnFood, foodOrigin } from '../foods/food'
import { type ParsedEntry, type WorkoutSet, parseLine, toExerciseKey } from '../parser/parseLine'

export type Entry = ParsedEntry & {
  id: string
  /** Helyi idő szerinti nap: ÉÉÉÉ-HH-NN. */
  date: string
  /** A mentés időpontja ezredmásodpercben. */
  createdAt: number
  /** Az eredeti beírt sor. */
  raw: string
}

/**
 * Az adatbázis eddig kiadott szerkezetei.
 *
 * SZABÁLY: kiadott verziót nem írunk át és nem törlünk. Változtatáskor új, nagyobb
 * számú verzió kerül a lista végére. Tábla nem törölhető (null érték tilos), és
 * a db.test.ts-be is felkerül az új verzió. A tesztek hibája megállítja a kirakást.
 */
export const SCHEMA_VERSIONS: { version: number; stores: Record<string, string> }[] = [
  { version: 1, stores: { entries: 'id, date, createdAt' } },
  // Az app saját adatai, pl. az utolsó export ideje.
  { version: 2, stores: { meta: 'key' } },
  // A napló korábbi állapotai, import és visszaállítás előttről.
  { version: 3, stores: { snapshots: '++id' } },
  // Csak a saját és a javított ételek; a beépített lista az app része (src/foods/catalog.ts).
  { version: 4, stores: { foods: 'id' } },
]

export const DB_NAME = 'edzesnaplo'

export type Snapshot = {
  id: number
  createdAt: number
  /** Mi előtt készült. */
  reason: 'import' | 'restore' | 'rename'
  entries: Entry[]
  /** A 0.7.0 előtt készült pillanatképekből hiányzik; ilyenkor az ételek változatlanok maradnak. */
  foods?: OwnFood[]
}

/** Minden, ami az exportba kerül. */
export type DiaryData = { entries: Entry[]; foods: OwnFood[]; goals?: Goals }

/** Napi célok; ami hiányzik, ahhoz nincs cél. */
export type Goals = { kcal?: number; protein?: number }

const KEPT_SNAPSHOTS = 5

export class DiaryDb extends Dexie {
  entries!: Table<Entry, string>
  meta!: Table<{ key: string; value: number }, string>
  snapshots!: Table<Snapshot, number, Omit<Snapshot, 'id'>>
  foods!: Table<OwnFood, string>

  constructor(name = DB_NAME) {
    // A Dexie közös gyorsítótára törlés után elavult listát adhat, ha két képernyőrész
    // ugyanazt kérdezi le. Ennyi adatnál nincs is rá szükség.
    super(name, { cache: 'disabled' })
    for (const { version, stores } of SCHEMA_VERSIONS) this.version(version).stores(stores)
  }
}

export const db = new DiaryDb()

export async function saveEntry(
  raw: string,
  parsed: ParsedEntry,
  { date, now = new Date(), target = db }: { date?: string; now?: Date; target?: DiaryDb } = {},
): Promise<Entry> {
  const entry: Entry = {
    ...parsed,
    id: crypto.randomUUID(),
    date: date ?? toLocalDate(now),
    createdAt: now.getTime(),
    raw: raw.trim(),
  }
  await putEntry(entry, target)
  return entry
}

/** Naponta egy lépésszám lehet: az új az aznapi korábbi helyére lép. */
async function putEntry(entry: Entry, target: DiaryDb): Promise<void> {
  await target.transaction('rw', target.entries, async () => {
    if (entry.type === 'steps') {
      await target.entries
        .where('date')
        .equals(entry.date)
        .filter((other) => other.type === 'steps' && other.id !== entry.id)
        .delete()
    }
    await target.entries.put(entry)
  })
}

/** Egy nap bejegyzései, a legfrissebb elöl. */
export async function getDay(date: string, target = db): Promise<Entry[]> {
  const entries = await target.entries.where('date').equals(date).sortBy('createdAt')
  return entries.reverse()
}

/** Két nap közötti bejegyzések, mindkét napot beleértve. */
export async function getRange(from: string, to: string, target = db): Promise<Entry[]> {
  return target.entries.where('date').between(from, to, true, true).toArray()
}

/** Az eredeti bejegyzést lecseréli; az azonosító és a mentés időpontja megmarad. */
export async function updateEntry(
  original: Entry,
  raw: string,
  parsed: ParsedEntry,
  date: string,
  target = db,
): Promise<Entry> {
  const entry: Entry = {
    ...parsed,
    id: original.id,
    date,
    createdAt: original.createdAt,
    raw: raw.trim(),
  }
  await putEntry(entry, target)
  return entry
}

export async function deleteEntry(id: string, target = db): Promise<void> {
  await target.entries.delete(id)
}

/** Törölt bejegyzés visszaállítása változatlan tartalommal. */
export async function restoreEntry(entry: Entry, target = db): Promise<void> {
  await putEntry(entry, target)
}

export async function getAll(target = db): Promise<Entry[]> {
  return target.entries.orderBy('createdAt').toArray()
}

export async function getDiaryData(target = db): Promise<DiaryData> {
  const [entries, foods, goals] = await Promise.all([getAll(target), getOwnFoods(target), getGoals(target)])
  return { entries, foods, goals }
}

/** Ami a megadott adatokból még nincs meg. A meglévőt soha nem cseréli le. */
export async function findMissing(data: DiaryData, target = db): Promise<DiaryData> {
  const [entries, foods] = await Promise.all([
    target.entries.bulkGet(data.entries.map((e) => e.id)),
    target.foods.bulkGet(data.foods.map((f) => f.id)),
  ])
  const missing: DiaryData = {
    entries: data.entries.filter((_, i) => !entries[i]),
    foods: data.foods.filter((_, i) => !foods[i]),
  }
  const goals = { ...data.goals }
  for (const key of Object.keys(await getGoals(target)) as (keyof Goals)[]) delete goals[key]
  if (Object.keys(goals).length) missing.goals = goals

  // Naponta egy lépésszám lehet, ezért ha arra a napra már van, a fájlban lévő kimarad.
  const stepDays = new Set((await getAll(target)).filter((e) => e.type === 'steps').map((e) => e.date))
  const isFree = (entry: Entry) => {
    if (entry.type !== 'steps') return true
    if (stepDays.has(entry.date)) return false
    stepDays.add(entry.date)
    return true
  }
  missing.entries = missing.entries.filter(isFree)
  return missing
}

/**
 * Csak a hiányzókat adja hozzá, előtte pillanatképet készít. Egy tranzakcióban fut:
 * hiba esetén semmi sem változik.
 */
export async function addMissing(data: DiaryData, target = db): Promise<DiaryData> {
  return target.transaction('rw', [target.entries, target.snapshots, target.foods, target.meta], async () => {
    const missing = await findMissing(data, target)
    if (missing.entries.length || missing.foods.length) await takeSnapshot('import', target)
    await target.entries.bulkAdd(missing.entries)
    await target.foods.bulkAdd(missing.foods)
    if (missing.goals) await setGoals({ ...(await getGoals(target)), ...missing.goals }, target)
    return missing
  })
}

/** Csak tranzakcióból hívható. Üres naplóról nem készít pillanatképet. */
async function takeSnapshot(reason: Snapshot['reason'], target: DiaryDb): Promise<void> {
  const entries = await target.entries.toArray()
  const foods = await target.foods.toArray()
  if (!entries.length && !foods.length) return
  await target.snapshots.add({ createdAt: Date.now(), reason, entries, foods })
  const ids = await target.snapshots.orderBy('id').primaryKeys()
  await target.snapshots.bulkDelete(ids.slice(0, -KEPT_SNAPSHOTS))
}

/** A pillanatképek, a legfrissebb elöl. */
export async function getSnapshots(target = db): Promise<Snapshot[]> {
  return target.snapshots.orderBy('id').reverse().toArray()
}

/** A naplót a pillanatkép állapotára cseréli. Előtte a mostaniról is készül egy. */
export async function restoreSnapshot(id: number, target = db): Promise<number> {
  return target.transaction('rw', target.entries, target.snapshots, target.foods, async () => {
    const snapshot = await target.snapshots.get(id)
    if (!snapshot) throw new Error('Ez a pillanatkép már nincs meg.')
    await takeSnapshot('restore', target)
    await target.entries.clear()
    await target.entries.bulkAdd(snapshot.entries)
    if (snapshot.foods) {
      await target.foods.clear()
      await target.foods.bulkAdd(snapshot.foods)
    }
    return snapshot.entries.length
  })
}

export async function getOwnFoods(target = db): Promise<OwnFood[]> {
  return target.foods.toArray()
}

/** Új étel felvétele vagy meglévő módosítása. A korábbi bejegyzéseket nem érinti. */
export async function saveFood(food: Food, target = db): Promise<OwnFood> {
  const own: OwnFood = { ...food, updatedAt: Date.now() }
  await target.foods.put(own)
  return own
}

/** A saját étel törlődik, a beépítettet csak elrejti. Visszaadja a korábbi sort a visszavonáshoz. */
export async function removeFood(food: Food, target = db): Promise<OwnFood | undefined> {
  return target.transaction('rw', target.foods, async () => {
    const before = await target.foods.get(food.id)
    if (foodOrigin(food.id) === 'sajat') await target.foods.delete(food.id)
    else await target.foods.put({ ...food, updatedAt: Date.now(), hidden: true })
    return before
  })
}

/** Visszaállítja a korábbi sort; ha nem volt, a beépített étel lesz érvényes. */
export async function resetFood(id: string, before: OwnFood | undefined, target = db): Promise<void> {
  if (before) await target.foods.put(before)
  else await target.foods.delete(id)
}

/** A korábbi edzés- és ételsorok ismétlés nélkül, a legfrissebb elöl. */
export async function getRecentLines(target = db): Promise<string[]> {
  const lines = new Map<string, string>()
  await target.entries.orderBy('createdAt').reverse().each(({ type, raw }) => {
    if (type !== 'food' && type !== 'workout') return
    const key = raw.toLocaleLowerCase('hu').replace(/\s+/g, ' ')
    if (!lines.has(key)) lines.set(key, raw)
  })
  return [...lines.values()]
}

/** Az ételek utolsó használata a bejegyzések alapján. */
export async function getFoodUsage(target = db): Promise<Map<string, number>> {
  const usedAt = new Map<string, number>()
  await target.entries.each((entry) => {
    if (entry.type !== 'food') return
    for (const { foodId } of entry.items ?? []) {
      usedAt.set(foodId, Math.max(usedAt.get(foodId) ?? 0, entry.createdAt))
    }
  })
  return usedAt
}

/**
 * Átnevezés; ha az új név már létező gyakorlaté, a kettő összevonódik. Az eredeti sorban is
 * kicseréli a nevet, különben szerkesztéskor visszajönne a régi. Előtte pillanatkép készül.
 */
export async function renameExercise(key: string, name: string, target = db): Promise<number> {
  return target.transaction('rw', target.entries, target.snapshots, target.foods, async () => {
    const entries = await target.entries.filter((e) => e.type === 'workout' && e.exerciseKey === key).toArray()
    if (!entries.length) return 0
    await takeSnapshot('rename', target)
    await target.entries.bulkPut(
      entries.map((entry): Entry =>
        entry.type === 'workout'
          ? { ...entry, exercise: name, exerciseKey: toExerciseKey(name), raw: renameLine(entry.raw, name, entry.sets) }
          : entry,
      ),
    )
    return entries.length
  })
}

/** A gyakorlat neve az első számjegyig tart. Ha így más jönne ki, a szettekből írja újra a sort. */
function renameLine(raw: string, name: string, sets: readonly WorkoutSet[]): string {
  const line = `${name} ${raw.slice(Math.max(raw.search(/\d/), 0))}`
  const result = parseLine(line)
  if (result.ok && result.entry.type === 'workout' && JSON.stringify(result.entry.sets) === JSON.stringify(sets)) {
    return line
  }
  const added = sets[0]?.addedKg
  return `${name} ${sets.map((s) => s.reps).join(',')}${added ? ` +${String(added).replace('.', ',')}` : ''}`
}

const GOAL_KEYS = { kcal: 'goalKcal', protein: 'goalProtein' } as const

export async function getGoals(target = db): Promise<Goals> {
  const [kcal, protein] = await target.meta.bulkGet([GOAL_KEYS.kcal, GOAL_KEYS.protein])
  return { ...(kcal && { kcal: kcal.value }), ...(protein && { protein: protein.value }) }
}

/** A hiányzó célt törli. */
export async function setGoals(goals: Goals, target = db): Promise<void> {
  await target.transaction('rw', target.meta, async () => {
    for (const field of ['kcal', 'protein'] as const) {
      const value = goals[field]
      if (value === undefined) await target.meta.delete(GOAL_KEYS[field])
      else await target.meta.put({ key: GOAL_KEYS[field], value })
    }
  })
}

const LAST_EXPORT = 'lastExportAt'

export async function setLastExport(at: number, target = db): Promise<void> {
  await target.meta.put({ key: LAST_EXPORT, value: at })
}

export async function getBackupInfo(target = db) {
  const [lastExport, first] = await Promise.all([
    target.meta.get(LAST_EXPORT),
    target.entries.orderBy('createdAt').first(),
  ])
  return { lastExportAt: lastExport?.value ?? null, firstEntryAt: first?.createdAt ?? null }
}

/** Megkéri a rendszert, hogy helyhiány esetén se törölje magától az adatokat. */
export async function requestPersistentStorage(): Promise<void> {
  try {
    await navigator.storage?.persist?.()
  } catch {
    // Csak kérés: ha a rendszer elutasítja, a mentés akkor is működik.
  }
}
