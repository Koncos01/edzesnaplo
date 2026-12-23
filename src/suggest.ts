import type { FoodIndex } from './foods/foodIndex'
import { toFoodKey } from './foods/foodIndex'

export type Suggestion = { line: string; label: string }

const LIMIT = 5

/**
 * Javaslatok a beírt szövegre: előbb a korábbi sorok (a legfrissebb elöl), utána az ételek.
 * Üres mezőnél a legutóbbi sorokat adja. Csak kitölti a mezőt, magától semmit nem ment.
 */
export function suggest(text: string, recentLines: readonly string[], foods: FoodIndex): Suggestion[] {
  const key = toFoodKey(text)
  const wanted = key ? key.split(' ') : []
  const lines: Suggestion[] = []
  for (const line of recentLines) {
    if (lines.length === LIMIT) break
    const lineKey = toFoodKey(line)
    if (lineKey === key) continue
    const words = lineKey.split(' ')
    if (wanted.every((w) => words.some((word) => word.startsWith(w)))) lines.push({ line, label: line })
  }

  // Étel a „kaja” szó nélkül is előjön; utána a név választéka a FoodHelp dolga.
  const isPlainWord = key.length >= 3 && !/\d/.test(key) && !/^(kaja|suly|testsuly|lepes)/.test(key)
  if (isPlainWord && lines.length < LIMIT) {
    const found = foods.search(text, LIMIT - lines.length)
    lines.push(...found.map((food) => ({ line: `kaja ${food.name} `, label: `kaja ${food.name}` })))
  }
  return lines
}
