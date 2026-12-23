import { type Food, type OwnFood, foodOrigin } from './food'

/** Kis-nagybetűtől, ékezettől és írásjelektől független alak; a tizedesvessző pont lesz. */
export function toFoodKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/(\d),(?=\d)/g, '$1.')
    .replace(/[^\p{L}\d.]+/gu, ' ')
    .replace(/(?<!\d)\.|\.(?!\d)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

type Row = { food: Food; key: string; aliasKeys: string[]; shortKey: string; words: string[] }

export type FoodIndex = {
  /** Az összes látható étel. */
  foods: readonly Food[]
  get: (id: string) => Food | undefined
  /** Teljes névre egyetlen étel, különben minden szóba jövő étel. */
  match: (name: string) => Food[]
  /** Keresés szókezdetekre, a leginkább szóba jövő elöl. */
  search: (query: string, limit?: number) => Food[]
}

/** A beépített ételeket a sajátokkal egyesíti. A `usedAt` az utolsó használat ideje ételenként. */
export function createFoodIndex(
  builtIn: readonly Food[],
  own: readonly OwnFood[] = [],
  usedAt: ReadonlyMap<string, number> = new Map(),
): FoodIndex {
  const merged = new Map<string, Food>(builtIn.map((food) => [food.id, food]))
  for (const food of own) {
    if (food.hidden) merged.delete(food.id)
    else merged.set(food.id, food)
  }
  const ownIds = new Set(own.map((food) => food.id))

  // Sorrend: amit már használtál, a saját ételeid, az alapételek, végül a Lidl.
  const rank = ({ id }: Food) => (ownIds.has(id) ? 0 : foodOrigin(id) === 'lidl' ? 2 : 1)
  const byPriority = (a: Food, b: Food) =>
    (usedAt.get(b.id) ?? 0) - (usedAt.get(a.id) ?? 0) || rank(a) - rank(b)

  const rows: Row[] = [...merged.values()].sort(byPriority).map((food) => {
    const names = [food.name, ...(food.aliases ?? [])]
    return {
      food,
      key: toFoodKey(food.name),
      aliasKeys: (food.aliases ?? []).map(toFoodKey),
      shortKey: toFoodKey(food.name.replace(/\s*\([^)]*\)$/, '')),
      words: toFoodKey([...names, food.originalName ?? ''].join(' ')).split(' '),
    }
  })

  const byWords = (key: string) => {
    if (!key) return rows
    const wanted = key.split(' ')
    const found = rows.filter(({ words }) => wanted.every((w) => words.some((word) => word.startsWith(w))))
    // A keresett szavakkal kezdődő név előbbre kerül, de a már használt ételek maradnak legelöl.
    const later = (row: Row) =>
      usedAt.has(row.food.id) ? 0 : `${row.shortKey} `.startsWith(`${key} `) ? 1 : 2
    return found.sort((a, b) => later(a) - later(b))
  }

  return {
    foods: rows.map((row) => row.food),
    get: (id) => merged.get(id),
    match: (name) => {
      const key = toFoodKey(name)
      if (!key) return []
      // Azonos teljes névnél a sorrend dönt, így a sajátod elsőbbséget élvez.
      const exact = rows.find((row) => row.key === key)
      if (exact) return [exact.food]
      const byAlias = rows.filter((row) => row.aliasKeys.includes(key))
      const chosen = byAlias.length ? byAlias : rows.filter((row) => row.shortKey === key)
      if (chosen.length === 1) return [chosen[0]!.food]
      const found = byWords(key).map((row) => row.food)
      return [...new Set([...chosen.map((row) => row.food), ...found])]
    },
    search: (query, limit = 50) => byWords(toFoodKey(query)).slice(0, limit).map((row) => row.food),
  }
}
