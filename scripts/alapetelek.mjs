// Összeállítja a data/alapetelek.json fájlt az USDA-táblából és a receptekből.
// Előtte töltsd le és csomagold ki a .cache/usda mappába a food.csv és food_nutrient.csv fájlt:
// https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip
// Futtatás: node scripts/alapetelek.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { DISHES, FOODS } from './alapetelek-lista.mjs'
import { FIELDS, computeDish } from './recept.mjs'

const NUTRIENTS = { 1008: 'kcal', 1003: 'protein', 1005: 'carbs', 1004: 'fat' }

const parse = (line) =>
  [...line.matchAll(/"((?:[^"]|"")*)"(?:,|$)|([^,]*)(?:,|$)/g)].map((m) => (m[1] ?? m[2] ?? '').replaceAll('""', '"'))
function readCsv(file) {
  const [head, ...lines] = readFileSync(`.cache/usda/${file}`, 'utf8').split(/\r?\n/).filter(Boolean)
  const columns = parse(head)
  return lines.map((line) => Object.fromEntries(parse(line).map((cell, i) => [columns[i], cell])))
}

const usda = new Map(readCsv('food.csv').map((f) => [f.fdc_id, { name: f.description }]))
for (const row of readCsv('food_nutrient.csv')) {
  const field = NUTRIENTS[row.nutrient_id]
  if (field) usda.get(row.fdc_id)[field] = Number(row.amount)
}

const foods = []
for (const [category, rows] of Object.entries(FOODS)) {
  for (const [id, name, fdcId, extra = {}] of rows) {
    const found = usda.get(String(fdcId))
    const missing = FIELDS.filter((field) => typeof found?.[field] !== 'number')
    if (missing.length) throw new Error(`${name} (${fdcId}): hiányzik: ${missing.join(', ')}`)
    foods.push({
      id: `alap:${id}`,
      name,
      category,
      ...Object.fromEntries(FIELDS.map((field) => [field, found[field]])),
      ...(extra.db && { pieceGrams: extra.db }),
      ...(extra.suruseg && { gramsPerMl: extra.suruseg }),
      ...(extra.mas && { aliases: extra.mas }),
      source: `USDA SR Legacy ${fdcId}: ${found.name}${extra.kozelites ? ' (közelítés, a legközelebbi étel)' : ''}`,
    })
  }
}
const byId = new Map(foods.map((f) => [f.id.slice(5), f]))
for (const [id, name, cookedGrams, ingredients, aliases] of DISHES) {
  foods.push({
    id: `alap:${id}`,
    name,
    category: 'Kész étel',
    ...computeDish(cookedGrams, ingredients, byId),
    ...(aliases && { aliases }),
    source: 'Becsült recept, USDA SR Legacy alapanyagokból számolva',
  })
}
writeFileSync('data/alapetelek.json', `[\n${foods.map((f) => JSON.stringify(f)).join(',\n')}\n]\n`)
console.log(`${foods.length} étel`)
