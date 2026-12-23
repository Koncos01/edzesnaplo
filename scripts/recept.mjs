export const FIELDS = ['kcal', 'protein', 'carbs', 'fat']

/** 100 g kész étel tápértéke a nyers hozzávalókból (gramm) és a főzés utáni tömegből. */
export function computeDish(cookedGrams, ingredients, foodsById) {
  return Object.fromEntries(
    FIELDS.map((field) => {
      let total = 0
      for (const [id, grams] of Object.entries(ingredients)) {
        const food = foodsById.get(id)
        if (!food) throw new Error(`Ismeretlen hozzávaló: ${id}`)
        total += (food[field] * grams) / 100
      }
      return [field, Math.round((total / cookedGrams) * 1000) / 10]
    }),
  )
}
