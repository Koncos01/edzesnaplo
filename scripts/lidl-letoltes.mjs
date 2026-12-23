// Egyszer futó script: az Open Food Facts teljes adatfájljából kiszűri a Lidl termékeit.
// A nagy fájlt (kb. 1,6 GB) menet közben szűri, a lemezre csak a találatok kerülnek (.cache mappa).
// Futtatás: node scripts/lidl-letoltes.mjs
// Adat: Open Food Facts (https://world.openfoodfacts.org), licenc: ODbL 1.0.
import { createWriteStream, mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { Readable } from 'node:stream'
import { createGunzip } from 'node:zlib'
import { setTimeout as sleep } from 'node:timers/promises'
import { OWN_BRANDS, toTag } from './lidl-markak.mjs'

const USER_AGENT = 'food-list-import-script/1.0'
const DUMP = 'https://static.openfoodfacts.org/data/en.openfoodfacts.org.products.csv.gz'
const COLUMNS = [
  'code', 'product_name', 'quantity', 'brands', 'brands_tags', 'categories_tags', 'stores', 'countries_tags',
  'last_modified_t', 'energy-kcal_100g', 'fat_100g', 'carbohydrates_100g', 'fiber_100g', 'polyols_100g',
  'alcohol_100g', 'proteins_100g',
]

mkdirSync('.cache', { recursive: true })

async function downloadDump() {
  const response = await fetch(DUMP, { headers: { 'User-Agent': USER_AGENT } })
  if (!response.ok) throw new Error(`Letöltési hiba: ${response.status}`)
  const out = createWriteStream('.cache/lidl-nyers.jsonl.tmp')
  const source = Readable.fromWeb(response.body)
  const unzip = source.pipe(createGunzip())
  source.on('error', (error) => unzip.destroy(error))

  let index
  let rows = 0
  let kept = 0
  for await (const line of createInterface({ input: unzip, crlfDelay: Infinity })) {
    if (!index) {
      const header = line.split('\t')
      index = COLUMNS.map((name) => [name, header.indexOf(name)])
      const missing = index.filter(([, i]) => i < 0).map(([name]) => name)
      if (missing.length) console.warn('Hiányzó oszlopok:', missing.join(', '))
      continue
    }
    rows++
    if (rows % 500000 === 0) console.log(`${rows} sor, ${kept} találat`)
    const cells = line.split('\t')
    const row = Object.fromEntries(index.map(([name, i]) => [name, i < 0 ? '' : (cells[i] ?? '')]))
    const brands = row.brands_tags.split(',').map(toTag)
    if (!/lidl/i.test(row.stores + row.brands) && !brands.some((b) => OWN_BRANDS.has(b))) continue
    kept++
    out.write(JSON.stringify(row) + '\n')
  }
  await new Promise((resolve, reject) => out.end((error) => (error ? reject(error) : resolve())))
  renameSync('.cache/lidl-nyers.jsonl.tmp', '.cache/lidl-nyers.jsonl')
  console.log(`Kész: ${rows} sorból ${kept} találat.`)
}

// Az adatfájlban nincs magyar név, ezért azt a keresőből kérjük (percenként legfeljebb 10 keresés).
async function downloadHungarianNames() {
  const names = {}
  for (let page = 1; ; page++) {
    const url =
      'https://world.openfoodfacts.org/api/v2/search?stores_tags=lidl&countries_tags=en:hungary' +
      `&fields=code,product_name_hu&page_size=100&page=${page}`
    let data
    for (let attempt = 1; !data; attempt++) {
      const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT } })
      if (response.ok) data = await response.json()
      else if (attempt === 8) throw new Error(`A kereső nem elérhető: ${response.status}`)
      await sleep(response.ok ? 7000 : 15000 * attempt)
    }
    for (const p of data.products) if (p.product_name_hu) names[p.code] = p.product_name_hu
    if (page * 100 >= data.count) break
  }
  writeFileSync('.cache/lidl-magyar-nevek.json', JSON.stringify(names, null, 2))
  console.log(`Magyar nevek: ${Object.keys(names).length}`)
}

await Promise.all([downloadDump(), downloadHungarianNames()])
