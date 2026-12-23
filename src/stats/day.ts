import type { ParsedEntry } from '../parser/parseLine'

type Macro = {
  /** Összeg grammban; null, ha egyik ételnél sincs megadva. */
  grams: number | null
  /** Hány ételnél hiányzik az adat. */
  missing: number
}

export type FoodTotals = { meals: number; kcal: number; protein: Macro; carbs: Macro; fat: Macro }

/** A nap ételeinek összege; null, ha nincs rögzített étel (ez hiányzó adat, nem 0 kcal). */
export function sumFood(entries: readonly ParsedEntry[]): FoodTotals | null {
  const foods = entries.filter((e) => e.type === 'food')
  if (!foods.length) return null
  const macro = (field: 'protein' | 'carbs' | 'fat'): Macro => {
    const known = foods.flatMap((f) => f[field] ?? [])
    return {
      grams: known.length ? known.reduce((a, b) => a + b, 0) : null,
      missing: foods.length - known.length,
    }
  }
  return {
    meals: foods.length,
    kcal: foods.reduce((sum, f) => sum + f.kcal, 0),
    protein: macro('protein'),
    carbs: macro('carbs'),
    fat: macro('fat'),
  }
}
