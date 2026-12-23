import { mondayOf, toLocalDate } from '../date'
import type { Entry } from '../db/db'

const COLUMNS = [
  'datum', 'het_hetfo', 'tipus', 'nev', 'szett', 'ismetles', 'plusz_suly_kg', 'kcal', 'feherje_g', 'szenhidrat_g',
  'zsir_g', 'mennyiseg', 'egyseg', 'testsuly_kg', 'lepes', 'bejegyzes_id', 'eredeti_sor',
] as const

type Row = Partial<Record<(typeof COLUMNS)[number], string | number | null>>

const quote = (value: string | number | null | undefined) => {
  const text = value == null ? '' : String(value)
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function toRows(entry: Entry): Row[] {
  if (entry.type === 'workout') {
    return entry.sets.map((set, i) => ({
      tipus: 'edzes', nev: entry.exercise, szett: i + 1, ismetles: set.reps, plusz_suly_kg: set.addedKg,
    }))
  }
  if (entry.type === 'weight') return [{ tipus: 'testsuly', testsuly_kg: entry.kg }]
  if (entry.type === 'steps') return [{ tipus: 'lepes', lepes: entry.count }]
  const foods = entry.items ?? [{ ...entry, name: null, amount: null, unit: null }]
  return foods.map((f) => ({
    tipus: 'kaja', nev: f.name, kcal: f.kcal, feherje_g: f.protein, szenhidrat_g: f.carbs, zsir_g: f.fat,
    mennyiseg: f.amount, egyseg: f.unit,
  }))
}

/**
 * Az egész napló elemzéshez: edzésnél szettenként, máskor bejegyzésenként egy sor.
 * Vessző az elválasztó, pont a tizedesjel, a hiányzó adat üres. Visszatölteni nem lehet.
 */
export function createCsv(entries: readonly Entry[], now = new Date()): { name: string; csv: string } {
  const rows = [...entries]
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
    .flatMap((entry) =>
      toRows(entry).map((row): Row => ({
        datum: entry.date, het_hetfo: mondayOf(entry.date), ...row, bejegyzes_id: entry.id, eredeti_sor: entry.raw,
      })),
    )
  const lines = [COLUMNS.join(','), ...rows.map((row) => COLUMNS.map((column) => quote(row[column])).join(','))]
  return { name: `edzesnaplo-${toLocalDate(now)}.csv`, csv: `${lines.join('\n')}\n` }
}
