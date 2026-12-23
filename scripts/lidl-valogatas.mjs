// A letöltött nyers találatokból (.cache/lidl-nyers.jsonl) összeállítja a data/lidl.json fájlt.
// 1. futás: node scripts/lidl-valogatas.mjs --jeloltek  → .cache/lidl-jeloltek.tsv (ezekhez kell magyar név)
// 2. futás: node scripts/lidl-valogatas.mjs             → data/lidl.json és data/osszesites.md
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { OWN_BRANDS, toTag } from './lidl-markak.mjs'

const TARGET = 500
const EU = new Set(
  ('austria belgium bulgaria croatia cyprus czech-republic denmark estonia finland france germany greece hungary ' +
    'ireland italy latvia lithuania luxembourg malta netherlands poland portugal romania slovakia slovenia spain sweden')
    .split(' ').map((c) => `en:${c}`),
)
// Elöl a kért kategóriák; a darabszám felső korlát, hogy egyik se szorítsa ki a többit.
const PRIORITY = { Csirke: 60, 'Darált hús': 40, Rizs: 30, Tészta: 60, Csoki: 80 }
// A bő jelöltlistából a végleges 500-ba ennyi csoki fér, hogy az alapvető ételek ne szoruljanak ki.
const FINAL_CHOCOLATE = 40
// A többi kategóriában ezek kerülnek előre: edzéshez és főzéshez gyakran használt alapanyagok.
const STAPLES = /túró|cottage|^tejföl|^natúr joghurt|^görög joghurt|kefir|^(uht |esl )?tej \d|pulykamell|combsonka|^gouda|^trappista|^vaj|zabpehely|fehérjeital|protein|fehérjés|magas fehérje|kenyér|lencse|bab(,| )/

const has = (row, pattern) => pattern.test(row.categories_tags)
const named = (row, pattern) => pattern.test(row.product_name)

function categoryOf(row) {
  if (has(row, /ground-(?:meat|beef|pork|chicken|turkey)|minced|ground-meats/) || named(row, /hackfleisch|\bhack\b|mince|darált|carne pic|viande hach|faschiert|gehakt|mlet[ée]|mielone|carne tocat/i)) return 'Darált hús'
  if (has(row, /en:chickens|chicken|poultr/) || named(row, /csirke|chicken|h[äa]hnchen|h[üu]hner|poulet|pollo|kurczak|ku[řr]ec[íi]|\bpui\b|piletina|pile[ćc]/i)) return 'Csirke'
  if (has(row, /en:chocolates|chocolate-bars|dark-chocolates|milk-chocolates|white-chocolates/)) return 'Csoki'
  if (has(row, /en:rices|basmati|jasmine-rice/) && !has(row, /cake|cracker|dessert|pudding|drink|meals/)) return 'Rizs'
  if (has(row, /en:pastas|spaghetti|dry-pastas/) && !has(row, /sauce|meals/)) return 'Tészta'
  if (has(row, /en:(?:beverages|sodas|waters)(?:,|$)|juices/) && !has(row, /milks|dairies/)) return 'Ital'
  if (has(row, /cheeses/)) return 'Sajt'
  if (has(row, /yogurts|milks|dairies|fermented-milk|creams|skyr|quark/)) return 'Tejtermék'
  if (has(row, /breads|viennoiseries|crackers|crispbread/)) return 'Pékáru'
  if (has(row, /breakfast-cereals|mueslis|flakes/)) return 'Müzli, gabonapehely'
  if (has(row, /nuts|seeds|dried-fruits/)) return 'Olajos mag, aszalvány'
  if (has(row, /meats|sausages|hams|prepared-meats/)) return 'Hús, felvágott'
  if (has(row, /fishes|seafood/)) return 'Hal'
  if (has(row, /meals|pizzas|soups/)) return 'Készétel'
  if (has(row, /ice-cream|frozen-dessert/)) return 'Jégkrém'
  if (has(row, /biscuits|cakes|sweet-snacks|confectioneries|candies|desserts/)) return 'Édesség'
  if (has(row, /salty-snacks|chips|crisps/)) return 'Sós nasi'
  if (has(row, /vegetables|fruits|legumes|canned|potatoes/)) return 'Zöldség, gyümölcs'
  if (has(row, /sauces|condiments|spreads|fats|oils/)) return 'Szósz, kence, olaj'
  return 'Egyéb'
}

const BRAND_NAMES = {
  'fin-carre': 'Fin Carré', 'j-d-gross': 'J. D. Gross', 'mister-choc': 'Mister Choc', 'way-to-go': 'Way To Go',
  mcennedy: 'McEnnedy', 'el-tequito': 'El Tequito', 'vita-d-or': "Vita D'or", 'hazank-kincse': 'Hazánk Kincsei',
  'hazank-kincsei': 'Hazánk Kincsei', 'pikok-pure': 'Pikok Pure', garaboncias: 'Garabonciás', 'the-mooore': 'The Mooore',
  'foodbox-azsiai-izek': 'Foodbox', 'campo-lago': 'Campo Largo', piros: 'Pilos', suino: 'Lidl', mochi: 'Lidl',
  'faluvegi-hus': 'Faluvégi Hús', 'pizza-d-oro': "Pizza d'Oro", friss: 'Lidl', 'golden-sun-lidl-hungary': 'Golden Sun',
  'alpenfest-style': 'Alpenfest', 'georg-parlasca-keksfabrik': 'Georg Parlasca',
}

const number = (text) => (text === '' ? null : Number(text))
const words = (text) => toTag(text).split('-').filter(Boolean).sort().join(' ')

const rows = readFileSync('.cache/lidl-nyers.jsonl', 'utf8').trim().split('\n').map((line) => JSON.parse(line))
const hungarianNames = JSON.parse(readFileSync('.cache/lidl-magyar-nevek.json', 'utf8'))
const dropped = {}
const drop = (reason) => void (dropped[reason] = (dropped[reason] ?? 0) + 1)

const candidates = []
for (const row of rows) {
  const countries = row.countries_tags.split(',')
  const hungarian = countries.includes('en:hungary')
  const own = row.brands_tags.split(',').map(toTag).filter((b) => OWN_BRANDS.has(b))
  const lidl = /lidl/i.test(row.stores + row.brands)
  if (!hungarian && (own.length === 0 || !countries.some((c) => EU.has(c)))) {
    drop('nem magyar, és nem uniós Lidl saját márka')
    continue
  }
  if (!row.product_name.trim()) { drop('nincs neve'); continue }
  if (!/^\d{8,14}$/.test(row.code)) { drop('nincs érvényes vonalkódja'); continue }
  const kcal = number(row['energy-kcal_100g'])
  const protein = number(row.proteins_100g)
  const carbs = number(row.carbohydrates_100g)
  const fat = number(row.fat_100g)
  const values = [kcal, protein, carbs, fat]
  if (values.includes(null)) { drop('hiányzó tápérték'); continue }
  if (values.some((v) => !(v >= 0)) || kcal > 900 || protein + carbs + fat > 101) { drop('lehetetlen tápérték'); continue }
  if (kcal < 5) { drop('kalóriamentes (víz, tea, fűszer)'); continue }
  const computed = 4 * protein + 4 * carbs + 9 * fat + 2 * (number(row.fiber_100g) ?? 0) -
    1.6 * (number(row.polyols_100g) ?? 0) + 5.6 * (number(row.alcohol_100g) ?? 0)
  const difference = Math.abs(kcal - computed)
  if (difference > 20 && difference > kcal * 0.15) { drop('a kcal nem egyezik a makrókkal'); continue }
  candidates.push({
    code: row.code, original: row.product_name.trim().replace(/\s+/g, ' '), quantity: row.quantity,
    brand: own[0] && own[0] !== 'lidl' ? own[0] : (own[1] ?? toTag(row.brands.split(',')[0] ?? '')),
    category: categoryOf(row), hungarian, lidl, own: own.length > 0,
    modified: Number(row.last_modified_t) || 0, kcal, protein, carbs, fat,
    liquid: /\d\s*(?:ml|cl|dl|l|liter|litre)\b/i.test(row.quantity),
  })
}

// Magyar termék előre, azon belül a biztosan Lidl, majd a frissebb adat.
candidates.sort((a, b) =>
  Number(b.hungarian) - Number(a.hungarian) || Number(b.lidl) - Number(a.lidl) || b.modified - a.modified || a.code.localeCompare(b.code))

const unique = []
const seenCodes = new Set()
const seenNames = new Map()
for (const c of candidates) {
  const code = c.code.replace(/^0+/, '')
  if (seenCodes.has(code)) { drop('ismétlődő vonalkód'); continue }
  seenCodes.add(code)
  const key = `${c.brand}|${words(c.original)}`
  const same = seenNames.get(key) ?? []
  if (same.some((s) => Math.abs(s.kcal - c.kcal) <= 10 && Math.abs(s.protein - c.protein) <= 1.5)) { drop('azonos termék más kiszerelésben vagy országban'); continue }
  seenNames.set(key, [...same, c])
  unique.push(c)
}

const namesFile = 'data/lidl-nevek.json'
const names = existsSync(namesFile) ? JSON.parse(readFileSync(namesFile, 'utf8')) : {}

if (process.argv.includes('--jeloltek')) {
  // Több jelölt kell, mint 500, mert az érthetetlen nevűek kiesnek.
  const count = {}
  const chosen = unique.filter((c) => {
    const limit = PRIORITY[c.category]
    if (!limit && !c.hungarian) return false
    count[c.category] = (count[c.category] ?? 0) + 1
    return !limit || count[c.category] <= limit
  })
  const order = Object.keys(PRIORITY)
  chosen.sort((a, b) => (order.includes(a.category) ? order.indexOf(a.category) : 9) - (order.includes(b.category) ? order.indexOf(b.category) : 9) || a.category.localeCompare(b.category))
  writeFileSync('.cache/lidl-jeloltek.tsv', chosen.map((c) =>
    [c.code, c.category, c.hungarian ? 'HU' : '-', c.brand, hungarianNames[c.code] ?? '', c.original, c.quantity, c.kcal, c.protein, c.carbs, c.fat].join('\t')).join('\n'))
  const table = {}
  for (const c of chosen) { table[c.category] ??= [0, 0]; table[c.category][c.hungarian ? 0 : 1]++ }
  console.log('Jelöltek (magyar / más EU):', chosen.length, table)
  console.log('Összes magyar:', unique.filter((c) => c.hungarian).length, 'Kiesett:', dropped)
} else {
  const { foods, notes } = finalSelection()
  const source = {
    name: 'Open Food Facts', url: 'https://world.openfoodfacts.org',
    license: 'Open Database License (ODbL) 1.0', licenseUrl: 'https://opendatacommons.org/licenses/odbl/1-0/',
  }
  writeFileSync('data/lidl.json',
    `{\n"source": ${JSON.stringify(source)},\n"foods": [\n${foods.map((f) => JSON.stringify(f)).join(',\n')}\n]\n}\n`)
  writeFileSync('data/osszesites.md', report(foods, notes))
  console.log(report(foods, notes))
}

/** A magyar név alapján pontosabb, mint a sok helyen hiányzó Open Food Facts-kategória. */
function categoryByName(name, fallback) {
  const rules = [
    ['Pékáru', /leveles tészta/],
    ['Sós nasi', /chips|sós pálcika|kukorica wafer/],
    ['Ital', /^gyümölcs- és zöldséglé/],
    ['Hús, felvágott', /disznósajt|virsli|(csemege|camping|csípős|paprikás|baromfi) szelet/],
    ['Szósz, kence, olaj', /mogyoróvaj/],
    ['Hal', /^(tonhal|alaszkai|csendes|norvég|lazacp)/],
    ['Müzli, gabonapehely', /müzli$|müzli \(/],
    ['Zöldség, gyümölcs', /kukorica(?!pehely|pely)|csicseriborsó|^edamame|zöldbab|zöldség|tök |zöldborsó|bébirépa|almapaprika|olíva|paradicsompüré|magozott meggy|madársaláta/],
    ['Darált hús', /darált hús|vegán darált|húsgolyó|fasírt/],
    ['Csoki', /csoki(?!s)|praliné|csokitrüffel|csokireszelék/],
    ['Édesség', /desszert|jégkrém|keksz|ostya|cukorka|pasztilla|praliné|puding|profiterol|brownie|csokis banán|szaloncukor|kürtőskalács|puszedli|babapiskóta|piskótatallér|amaretti|spekulatius|túró rudi|szelet$|zabszelet|fehérjeszelet|aranygaluska|rúd$|mousse|madártej|teasütemény|spíler|gesztenyepüré/],
    ['Készétel', /leves|lasagne|pizza|saláta|gombóc|nudli|tekercs|sushi|gyoza|tortelloni|tortellini|rakott|székely|krokett|rántott|halászlé|panini|paprikás krumpli|rizses hús|chilis bab|lecsó hagymával|bableves|szőlőlevél|kaszinótojás|taco/],
    ['Csirke', /csirke/],
    ['Rizs', /rizs, (nyers|főtt)|rizs$/],
    ['Tészta', /tészta|spagetti|penne|makaróni|gnocchi|tagliatelle|tagliolini|orecchiette|nokedli|nagykocka|metélt|trofie|fusilloni|campanelle/],
    ['Ital', /ital|lé( |$)|nektár|kóla|tonic|limonádé|jeges tea|smoothie|shot|gyömbér üdítő|forró csokoládé por|^citrom ízesítő/],
    ['Sajt', /sajt|mozzarella|camembert|parenyica|cheddar|trappista|kéksajt/],
    ['Tejtermék', /tej|joghurt|kefir|túró|vaj( |$|káv)|cottage|quark|tzatziki/],
    ['Hús, felvágott', /kolbász|virsli|sonka|szalámi|bacon|párizsi|máj|sertés|pulyka|marha|csülök|debreceni|baromfi|szalonna|tepertő|csemege szelet|camping szelet|csípős szelet|felvágott|coppa|prosciutto|disznósajt|virsli/],
    ['Hal', /hal|lazac|makréla/],
    ['Pékáru', /kenyér|zsemle|buci|kifli|tortilla|croissant|stangli|kétszersült|perec|palacsinta|leveles tészta/],
    ['Szósz, kence, olaj', /szósz|ketchup|majonéz|krém|lekvár|dzsem|hummusz|guacamole|torma|olaj|zsír/],
    ['Olajos mag, aszalvány', /dió|mandula|mogyoró|mag( |$)|magkeverék|pisztácia|mazsola|kesudió|mák|napraforgó|magozott/],
  ]
  return rules.find(([, pattern]) => pattern.test(name))?.[0] ?? fallback
}

function brandName(tag) {
  const core = tag.replace(/-by-lidl|-lidl|^lidl-/g, '').replace(/-hungary/, '')
  if (core === '' || core === 'lidl') return 'Lidl'
  return BRAND_NAMES[core] ?? core.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ')
}

function finalSelection() {
  const notes = { unnamed: 0, sameName: 0, overTarget: 0 }
  const seen = new Set()
  const usable = []
  for (const c of unique) {
    const name = names[c.code]
    if (!name) { notes.unnamed++; continue }
    const category = categoryByName(name, c.category)
    const display = `${name} (${brandName(c.brand)})`
    // A lista szerint magyar termék az első, ezért azonos névnél az marad.
    if (seen.has(display)) { notes.sameName++; continue }
    seen.add(display)
    usable.push({ c, category, display })
  }
  const chosen = new Set()
  const count = {}
  for (const u of usable) {
    const limit = u.category === 'Csoki' ? FINAL_CHOCOLATE : PRIORITY[u.category]
    if (!limit || (count[u.category] ?? 0) >= limit) continue
    count[u.category] = (count[u.category] ?? 0) + 1
    chosen.add(u)
  }
  // A maradék helyeken a többi kategória felváltva kap helyet, hogy mindenből legyen.
  const others = Map.groupBy(usable.filter((u) => !PRIORITY[u.category]), (u) => u.category)
  for (const list of others.values()) {
    list.sort((a, b) => Number(STAPLES.test(b.display)) - Number(STAPLES.test(a.display)))
  }
  while (chosen.size < TARGET && [...others.values()].some((list) => list.length)) {
    for (const list of others.values()) {
      if (list.length && chosen.size < TARGET) chosen.add(list.shift())
    }
  }
  notes.overTarget = usable.length - chosen.size
  const order = Object.keys(PRIORITY)
  const rank = (category) => (order.indexOf(category) + 1 || 99)
  const round = (n) => Math.round(n * 10) / 10
  const foods = [...chosen]
    .sort((a, b) => rank(a.category) - rank(b.category) || a.category.localeCompare(b.category, 'hu') || a.display.localeCompare(b.display, 'hu'))
    .map(({ c, category, display }) => ({
      id: `lidl:${c.code}`, name: display, originalName: c.original, category,
      market: c.hungarian ? 'hu' : 'eu',
      kcal: round(c.kcal), protein: round(c.protein), carbs: round(c.carbs), fat: round(c.fat),
      // Folyadéknál a csomagolás 100 ml-re adja meg az értékeket: 1 ml = 1 egység.
      ...(isDrinkable(names[c.code], c) ? { gramsPerMl: 1 } : {}),
    }))
  return { foods, notes }
}

function isDrinkable(name) {
  if (/filé|por( |$)|desszert|szelet|puding|keksz|perec|kenyér|savanyú|sózott|lében|mozzarella|szamócás/.test(name)) return false
  return /(^| )(tej|kefir)( |$)|teljes tej|ital( |$)|lé( |$)|nektár|kóla|tonic|limonádé|tea|smoothie|shot|tejszín|leves$/.test(name) && !/teavaj|teasüt|leves|jégkrém|kefiré/.test(name)
}

function report(foods, notes) {
  const count = Object.entries(Object.groupBy(foods, (f) => f.category))
  const table = count.map(([category, list]) =>
    `| ${category} | ${list.filter((f) => f.market === 'hu').length} | ${list.filter((f) => f.market === 'eu').length} | ${list.length} |`)
  const hungarian = foods.filter((f) => f.market === 'hu').length
  const reasons = [
    ...Object.entries(dropped),
    ['nem került sorra (külföldi termék az 500 fölött), vagy a nevéből nem egyértelmű, mi ez', notes.unnamed],
    ['azonos magyar név ugyanattól a márkától', notes.sameName],
    [`már nem fért bele az ${TARGET}-ba`, notes.overTarget],
  ].sort((a, b) => b[1] - a[1])
  const total = foods.length + reasons.reduce((sum, [, n]) => sum + n, 0)
  return `# Lidl-termékek összesítése

A \`scripts/lidl-valogatas.mjs\` készíti. Forrás: Open Food Facts (ODbL 1.0).

Átnézett termék: ${total}. Bekerült: **${foods.length}** (magyar piacon is jelölt: ${hungarian}, más uniós ország: ${foods.length - hungarian}).

| Kategória | Magyar | Más EU | Összesen |
|---|---:|---:|---:|
${table.join('\n')}

## Ami kimaradt

| Ok | Darab |
|---|---:|
${reasons.map(([reason, n]) => `| ${reason} | ${n} |`).join('\n')}
`
}
