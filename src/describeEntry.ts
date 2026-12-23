import type { ParsedEntry } from './parser/parseLine'

const number = new Intl.NumberFormat('hu', { useGrouping: false, maximumFractionDigits: 3 })
export const fmt = (n: number) => number.format(n)

export const capitalize = (text: string) => text.charAt(0).toLocaleUpperCase('hu') + text.slice(1)

/** A bejegyzés olvasható magyar leírása az előnézethez és a listákhoz. */
export function describeEntry(entry: ParsedEntry): { title: string; detail: string } {
  if (entry.type === 'weight') return { title: 'Testsúly', detail: `${fmt(entry.kg)} kg` }
  if (entry.type === 'steps') return { title: 'Lépésszám', detail: `${fmt(entry.count)} lépés` }

  if (entry.type === 'food') {
    const macros = [
      ['fehérje', entry.protein],
      ['szénhidrát', entry.carbs],
      ['zsír', entry.fat],
    ] as const
    const given = macros.flatMap(([name, grams]) => (grams === null ? [] : `${fmt(grams)} g ${name}`))
    const missing = macros.flatMap(([name, grams]) => (grams === null ? name : []))
    const items = entry.items?.map((item) => `${capitalize(item.name)} ${fmt(item.amount)} ${item.unit}`)
    return {
      title: items?.length ? items.join(' + ') : 'Kaja',
      detail:
        [`${fmt(entry.kcal)} kcal`, ...given].join(', ') +
        (missing.length ? ` (nincs megadva: ${missing.join(', ')})` : ''),
    }
  }

  const { sets } = entry
  const reps = sets.map((s) => s.reps)
  const same = reps.every((n) => n === reps[0])
  const addedKg = sets[0]?.addedKg ?? 0
  return {
    title: entry.exercise,
    detail:
      (same
        ? `${sets.length} szett × ${reps[0]} ismétlés`
        : `${sets.length} szett: ${reps.join(', ')} ismétlés`) +
      (addedKg ? `, +${fmt(addedKg)} kg` : ''),
  }
}
