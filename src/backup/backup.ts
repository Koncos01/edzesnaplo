import { addDays, isValidDate, toLocalDate } from '../date'
import type { DiaryData, Entry, Goals } from '../db/db'
import type { OwnFood } from '../foods/food'
import { AMOUNT_UNITS, type FoodItem, type ParsedEntry, toExerciseKey } from '../parser/parseLine'

const APP = 'edzesnaplo'
// Új adatfajta bevezetésekor emelni kell. A régebbi formátumok mindig olvashatók maradnak.
// 1: bejegyzések; 2: saját ételek, névből számolt ételek, lépésszám és célok (0.7.0).
const FORMAT_VERSION = 2
const REMIND_AFTER_DAYS = 7

export type BackupResult = { ok: true; data: DiaryData } | { ok: false; error: string }

export function createBackup({ entries, foods, goals = {} }: DiaryData, now = new Date()): { name: string; json: string } {
  return {
    name: `edzesnaplo-${toLocalDate(now)}.json`,
    json: JSON.stringify(
      { app: APP, formatVersion: FORMAT_VERSION, exportedAt: now.toISOString(), entries, foods, goals },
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

  // Az 1. formátumban még nem voltak ételek.
  const foods = new Map<string, OwnFood>()
  if (data.formatVersion >= 2) {
    if (!Array.isArray(data.foods)) return { ok: false, error: 'A mentésből hiányzik az ételek listája.' }
    for (const [index, item] of data.foods.entries()) {
      const food = readFood(item)
      if (!food) return { ok: false, error: `A fájl ${index + 1}. étele hibás.` }
      if (!foods.has(food.id)) foods.set(food.id, food)
    }
  }
  const goals = data.formatVersion >= 2 ? readGoals(data.goals) : {}
  if (!goals) return { ok: false, error: 'A mentésben lévő célok hibásak.' }
  return {
    ok: true,
    data: {
      entries: [...entries.values()],
      foods: [...foods.values()],
      ...(Object.keys(goals).length > 0 && { goals }),
    },
  }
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

function readGoals(value: unknown): Goals | null {
  if (!isObject(value)) return null
  const { kcal, protein } = value
  if (![kcal, protein].every((v) => v === undefined || (isAmount(v) && v > 0))) return null
  return { ...(isAmount(kcal) && { kcal }), ...(isAmount(protein) && { protein }) }
}

function readFood(item: unknown): OwnFood | null {
  if (!isObject(item)) return null
  const { id, name, kcal, protein, carbs, fat, updatedAt, pieceGrams, gramsPerMl, hidden } = item
  if (!isText(id) || !isText(name) || !isAmount(updatedAt) || !isAmount(kcal)) return null
  if (!isAmountOrNull(protein) || !isAmountOrNull(carbs) || !isAmountOrNull(fat)) return null
  if (![pieceGrams, gramsPerMl].every((v) => v === undefined || (isAmount(v) && v > 0))) return null
  if (hidden !== undefined && hidden !== true) return null
  const { aliases, originalName, category, source } = item
  if (![originalName, category, source].every((v) => v === undefined || typeof v === 'string')) return null
  if (aliases !== undefined && !(Array.isArray(aliases) && aliases.every(isText))) return null
  // A hiányzó mezők hiányozzanak a visszaolvasott ételből is.
  const optional = { pieceGrams, gramsPerMl, aliases, originalName, category, source, hidden }
  const given = Object.fromEntries(Object.entries(optional).filter(([, value]) => value !== undefined))
  return { id, name, kcal, protein, carbs, fat, ...given, updatedAt }
}

function readItems(items: unknown): FoodItem[] | null {
  if (!Array.isArray(items) || items.length === 0) return null
  const valid = items.flatMap((item: unknown): FoodItem[] => {
    if (!isObject(item)) return []
    const { foodId, name, amount, grams, kcal, protein, carbs, fat } = item
    const unit = AMOUNT_UNITS.find((u) => u === item.unit)
    if (!isText(foodId) || !isText(name) || !unit || !isAmount(amount) || !isAmount(grams)) return []
    if (!isAmount(kcal) || !isAmountOrNull(protein) || !isAmountOrNull(carbs) || !isAmountOrNull(fat)) return []
    return [{ foodId, name, amount, unit, grams, kcal, protein, carbs, fat }]
  })
  return valid.length === items.length ? valid : null
}

function readParsed(item: Obj): ParsedEntry | null {
  if (item.type === 'weight') {
    return isAmount(item.kg) && item.kg > 0 ? { type: 'weight', kg: item.kg } : null
  }
  if (item.type === 'steps') {
    const { count } = item
    return isAmount(count) && Number.isInteger(count) && count > 0 ? { type: 'steps', count } : null
  }
  if (item.type === 'food') {
    const { kcal, protein, carbs, fat } = item
    if (!isAmount(kcal) || !isAmountOrNull(protein) || !isAmountOrNull(carbs) || !isAmountOrNull(fat)) return null
    if (item.items === undefined) return { type: 'food', kcal, protein, carbs, fat }
    const items = readItems(item.items)
    return items && { type: 'food', kcal, protein, carbs, fat, items }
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
