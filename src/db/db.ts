import Dexie, { type Table } from 'dexie'
import { toLocalDate } from '../date'
import type { ParsedEntry } from '../parser/parseLine'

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
 *
 * Később így bővíthető: a saját ételadatbázis és a napi lépésszám is új tábla
 * lehet egy új verzióban, a meglévő bejegyzések átírása nélkül.
 */
export const SCHEMA_VERSIONS: { version: number; stores: Record<string, string> }[] = [
  { version: 1, stores: { entries: 'id, date, createdAt' } },
  // Az app saját adatai, pl. az utolsó export ideje.
  { version: 2, stores: { meta: 'key' } },
  // A napló korábbi állapotai, import és visszaállítás előttről.
  { version: 3, stores: { snapshots: '++id' } },
]

export const DB_NAME = 'edzesnaplo'

export type Snapshot = {
  id: number
  createdAt: number
  /** Mi előtt készült. */
  reason: 'import' | 'restore'
  entries: Entry[]
}

const KEPT_SNAPSHOTS = 5

export class DiaryDb extends Dexie {
  entries!: Table<Entry, string>
  meta!: Table<{ key: string; value: number }, string>
  snapshots!: Table<Snapshot, number, Omit<Snapshot, 'id'>>

  constructor(name = DB_NAME) {
    super(name)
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
  await target.entries.add(entry)
  return entry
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
  await target.entries.put(entry)
  return entry
}

export async function deleteEntry(id: string, target = db): Promise<void> {
  await target.entries.delete(id)
}

/** Törölt bejegyzés visszaállítása változatlan tartalommal. */
export async function restoreEntry(entry: Entry, target = db): Promise<void> {
  await target.entries.put(entry)
}

export async function getAll(target = db): Promise<Entry[]> {
  return target.entries.orderBy('createdAt').toArray()
}

/** Hány bejegyzés hiányzik a naplóból a megadottak közül. */
export async function countMissing(entries: readonly Entry[], target = db): Promise<number> {
  const existing = await target.entries.bulkGet(entries.map((e) => e.id))
  return existing.filter((e) => !e).length
}

/**
 * Csak a hiányzókat adja hozzá, előtte pillanatképet készít. Egy tranzakcióban fut:
 * hiba esetén semmi sem változik.
 */
export async function addMissingEntries(entries: readonly Entry[], target = db): Promise<number> {
  return target.transaction('rw', target.entries, target.snapshots, async () => {
    const existing = await target.entries.bulkGet(entries.map((e) => e.id))
    const missing = entries.filter((_, i) => !existing[i])
    if (missing.length) await takeSnapshot('import', target)
    await target.entries.bulkAdd(missing)
    return missing.length
  })
}

/** Csak tranzakcióból hívható. Üres naplóról nem készít pillanatképet. */
async function takeSnapshot(reason: Snapshot['reason'], target: DiaryDb): Promise<void> {
  const entries = await target.entries.toArray()
  if (!entries.length) return
  await target.snapshots.add({ createdAt: Date.now(), reason, entries })
  const ids = await target.snapshots.orderBy('id').primaryKeys()
  await target.snapshots.bulkDelete(ids.slice(0, -KEPT_SNAPSHOTS))
}

/** A pillanatképek, a legfrissebb elöl. */
export async function getSnapshots(target = db): Promise<Snapshot[]> {
  return target.snapshots.orderBy('id').reverse().toArray()
}

/** A naplót a pillanatkép állapotára cseréli. Előtte a mostaniról is készül egy. */
export async function restoreSnapshot(id: number, target = db): Promise<number> {
  return target.transaction('rw', target.entries, target.snapshots, async () => {
    const snapshot = await target.snapshots.get(id)
    if (!snapshot) throw new Error('Ez a pillanatkép már nincs meg.')
    await takeSnapshot('restore', target)
    await target.entries.clear()
    await target.entries.bulkAdd(snapshot.entries)
    return snapshot.entries.length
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
