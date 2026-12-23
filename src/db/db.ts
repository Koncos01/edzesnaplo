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
 */
export const SCHEMA_VERSIONS: { version: number; stores: Record<string, string> }[] = [
  { version: 1, stores: { entries: 'id, date, createdAt' } },
]

export const DB_NAME = 'edzesnaplo'

export class DiaryDb extends Dexie {
  entries!: Table<Entry, string>

  constructor(name = DB_NAME) {
    super(name)
    for (const { version, stores } of SCHEMA_VERSIONS) this.version(version).stores(stores)
  }
}

export const db = new DiaryDb()

export async function saveEntry(
  raw: string,
  parsed: ParsedEntry,
  now = new Date(),
  target = db,
): Promise<Entry> {
  const entry: Entry = {
    ...parsed,
    id: crypto.randomUUID(),
    date: toLocalDate(now),
    createdAt: now.getTime(),
    raw: raw.trim(),
  }
  await target.entries.add(entry)
  return entry
}

export async function getLastEntry(target = db): Promise<Entry | undefined> {
  return target.entries.orderBy('createdAt').last()
}

/** Megkéri a rendszert, hogy helyhiány esetén se törölje magától az adatokat. */
export async function requestPersistentStorage(): Promise<void> {
  try {
    await navigator.storage?.persist?.()
  } catch {
    // Csak kérés: ha a rendszer elutasítja, a mentés akkor is működik.
  }
}
