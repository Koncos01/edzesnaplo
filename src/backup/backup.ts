import { addDays, isValidDate, toLocalDate } from '../date'
import type { Entry } from '../db/db'
import { type ParsedEntry, toExerciseKey } from '../parser/parseLine'

const APP = 'edzesnaplo'
// Új adatfajta (pl. ételadatbázis, lépésszám) bevezetésekor emelni kell.
const FORMAT_VERSION = 1
const REMIND_AFTER_DAYS = 7

export type BackupResult = { ok: true; entries: Entry[] } | { ok: false; error: string }

export function createBackup(entries: readonly Entry[], now = new Date()): { name: string; json: string } {
  return {
    name: `edzesnaplo-${toLocalDate(now)}.json`,
    json: JSON.stringify(
      { app: APP, formatVersion: FORMAT_VERSION, exportedAt: now.toISOString(), entries },
      null,
      2,
    ),
  }
}

/** Az egész fájlt ellenőrzi. Egyetlen hibás bejegyzésnél is hibát ad, részleges eredményt soha. */
export function readBackup(json: string): BackupResult {
  let data: unknown
  try {
    data = JSON.parse(json)
  } catch {
    return { ok: false, error: 'Ez a fájl sérült, vagy nem JSON-fájl.' }
  }
  if (!isObject(data) || data.app !== APP || !Array.isArray(data.entries)) {
    return { ok: false, error: 'Ez nem az Edzésnapló mentése.' }
  }
  if (typeof data.formatVersion !== 'number' || data.formatVersion < 1) {
    return { ok: false, error: 'A mentés verziója hiányzik vagy hibás.' }
  }
  if (data.formatVersion > FORMAT_VERSION) {
    return { ok: false, error: 'Ez a mentés az app újabb verziójával készült. Előbb frissítsd az appot.' }
  }

  const entries = new Map<string, Entry>()
  for (const [index, item] of data.entries.entries()) {
    const entry = readEntry(item)
    if (!entry) return { ok: false, error: `A fájl ${index + 1}. bejegyzése hibás.` }
    if (!entries.has(entry.id)) entries.set(entry.id, entry)
  }
  return { ok: true, entries: [...entries.values()] }
}

/** Emlékeztessen-e: 7 napja volt az utolsó export, vagy ha még nem volt, az első bejegyzés. */
export function isBackupDue(
  lastExportAt: number | null,
  firstEntryAt: number | null,
  today: string,
): boolean {
  const since = firstEntryAt === null ? null : (lastExportAt ?? firstEntryAt)
  return since !== null && addDays(toLocalDate(new Date(since)), REMIND_AFTER_DAYS) <= today
}

type Obj = Record<string, unknown>
const isObject = (value: unknown): value is Obj =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== ''
const isAmount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0
const isAmountOrNull = (value: unknown): value is number | null => value === null || isAmount(value)

function readEntry(item: unknown): Entry | null {
  if (!isObject(item)) return null
  const { id, date, createdAt, raw } = item
  if (!isText(id) || !isText(raw) || !isAmount(createdAt) || createdAt > 8.64e15) return null
  if (typeof date !== 'string' || !isValidDate(date)) return null
  const parsed = readParsed(item)
  return parsed && { ...parsed, id, date, createdAt, raw }
}

function readParsed(item: Obj): ParsedEntry | null {
  if (item.type === 'weight') {
    return isAmount(item.kg) && item.kg > 0 ? { type: 'weight', kg: item.kg } : null
  }
  if (item.type === 'food') {
    const { kcal, protein, carbs, fat } = item
    return isAmount(kcal) && isAmountOrNull(protein) && isAmountOrNull(carbs) && isAmountOrNull(fat)
      ? { type: 'food', kcal, protein, carbs, fat }
      : null
  }
  if (item.type === 'workout') {
    const { exercise, sets } = item
    if (!isText(exercise) || !Array.isArray(sets) || sets.length === 0) return null
    const valid = sets.flatMap((set: unknown) =>
      isObject(set) && isAmount(set.reps) && Number.isInteger(set.reps) && set.reps > 0 && isAmount(set.addedKg)
        ? { reps: set.reps, addedKg: set.addedKg }
        : [],
    )
    return valid.length === sets.length
      ? { type: 'workout', exercise, exerciseKey: toExerciseKey(exercise), sets: valid }
      : null
  }
  return null
}
