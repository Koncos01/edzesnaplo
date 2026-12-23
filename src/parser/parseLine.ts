// Sorértelmező: egy beírt sorból bejegyzést vagy magyar hibaüzenetet ad.
// Nem függ a felülettől és az adatbázistól: az ételkeresőt paraméterként kapja.
// Amit nem ért, azt nem találgatja.
import type { Food } from '../foods/food'

export type WorkoutSet = {
  reps: number
  /** Plusz súly kg-ban; 0, ha nem volt megadva. */
  addedKg: number
}

export type WorkoutEntry = {
  type: 'workout'
  /** Megjelenített név, pl. „Húzódzkodás”. */
  exercise: string
  /** Összehasonlításhoz: kis-nagybetűtől, ékezettől és kötőjeltől független. */
  exerciseKey: string
  sets: WorkoutSet[]
}

export const AMOUNT_UNITS = ['g', 'dkg', 'kg', 'ml', 'dl', 'l', 'db'] as const
export type AmountUnit = (typeof AMOUNT_UNITS)[number]

/** Név alapján számolt étel. Az értékek a mentéskoriak, az étel későbbi módosítása nem írja át. */
export type FoodItem = {
  foodId: string
  name: string
  amount: number
  unit: AmountUnit
  grams: number
  kcal: number
  protein: number | null
  carbs: number | null
  fat: number | null
}

export type FoodEntry = {
  type: 'food'
  kcal: number
  /** Grammban. A null azt jelenti: nincs megadva (nem 0 g). */
  protein: number | null
  carbs: number | null
  fat: number | null
  /** Csak akkor van, ha az app számolt a névből és a mennyiségből. */
  items?: FoodItem[]
}

export type BodyWeightEntry = { type: 'weight'; kg: number }

/** Naponta egy van belőle, lásd saveEntry. */
export type StepsEntry = { type: 'steps'; count: number }

export type ParsedEntry = WorkoutEntry | FoodEntry | BodyWeightEntry | StepsEntry

/** Miért nem számolható az étel. Az `amount` a beírt mennyiség szövege, vagy üres. */
export type FoodProblem =
  | { kind: 'choose'; candidates: Food[]; amount: string }
  | { kind: 'unknown'; name: string; amount: string }

export type ParseResult =
  | { ok: true; entry: ParsedEntry }
  | { ok: false; error: string; food?: FoodProblem }

/** Teljes névre egyetlen ételt ad, különben minden szóba jövőt. */
export type FoodLookup = (name: string) => Food[]

const LIMITS = {
  sets: 50,
  reps: 1000,
  addedKg: 500,
  kcal: 10000,
  macro: 1000,
  grams: 10000,
  bodyKgMin: 20,
  bodyKgMax: 300,
  steps: 200000,
}

const NUMBER = String.raw`\d+(?:[.,]\d+)?`

const BODY_WEIGHT = new RegExp(String.raw`^(${NUMBER})\s*(?:kg)?$`)
const FOOD_ITEM = new RegExp(String.raw`^(${NUMBER})\s*(?:g\s+)?([a-z]+)(?:[\s,;]+|$|(?=\d))`)
// Név (számjegy nélkül), majd „4x8” vagy „5,4,3”, végül esetleg „+10” vagy „+7,5 kg”.
const WORKOUT = new RegExp(
  String.raw`^(\p{L}[\p{L}\s\-'’./()]*?)\s+` +
    String.raw`(?:(\d+)\s*x\s*(\d+)|(\d+(?:\s*,\s*\d+)*))` +
    String.raw`(?:\s*\+\s*(${NUMBER})\s*(?:kg)?)?$`,
  'iu',
)

type FoodField = 'kcal' | 'protein' | 'carbs' | 'fat'

const FOOD_UNITS = new Map<string, FoodField>([
  ['kcal', 'kcal'],
  ['f', 'protein'],
  ['feherje', 'protein'],
  ['sz', 'carbs'],
  ['szenhidrat', 'carbs'],
  ['zs', 'fat'],
  ['zsir', 'fat'],
])

const FIELD_NAMES: Record<FoodField, string> = {
  kcal: 'kcal',
  protein: 'fehérje',
  carbs: 'szénhidrát',
  fat: 'zsír',
}

// Ha ilyen szó áll a gyakorlat nevében, az szinte biztosan elírt sor.
const NOT_IN_EXERCISE = new Set(['x', 'kg', 'g', 'kcal', 'feherje', 'szenhidrat', 'zsir'])

const fail = (error: string): ParseResult => ({ ok: false, error })
const toNumber = (text: string) => Number(text.replace(',', '.'))

/** Kisbetűs, ékezet nélküli alak. */
const plain = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export function toExerciseKey(name: string): string {
  return plain(name).replace(/[\s\-‐-―]+/g, ' ').trim()
}

export function parseLine(input: string, findFoods: FoodLookup = () => []): ParseResult {
  const line = input
    .normalize('NFC')
    .replace(/[×✕✖*]/g, 'x')
    .replace(/[‐-―]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
  if (!line) return fail('Írj be egy sort, például: húzódzkodás 4x8 +10')

  const [, keyword, rest = ''] = /^(kaja|suly|testsuly)(?![a-z])(.*)$/.exec(plain(line)) ?? []
  if (keyword === 'kaja') return parseFood(rest.trim(), line.slice(keyword.length).trim(), findFoods)
  if (keyword) return parseBodyWeight(rest.trim())
  // Csak szám előtt kulcsszó, így a „lépés” más gyakorlat neve is lehet.
  const steps = /^lepes(?:ek|szam)?\s*:?\s*(?=\d|$)(.*)$/.exec(plain(line))?.[1]
  if (steps !== undefined && !/\dx\d|\d x \d/.test(steps)) return parseSteps(steps)
  return parseWorkout(line)
}

function parseBodyWeight(text: string): ParseResult {
  const match = BODY_WEIGHT.exec(text)
  if (!match) return fail('A testsúlyt így írd: súly 78,4')
  const kg = toNumber(match[1]!)
  if (kg < LIMITS.bodyKgMin || kg > LIMITS.bodyKgMax) {
    return fail(`A testsúly ${LIMITS.bodyKgMin} és ${LIMITS.bodyKgMax} kg között lehet.`)
  }
  return { ok: true, entry: { type: 'weight', kg } }
}

function parseSteps(text: string): ParseResult {
  // „8 432” és „8.432” ezres tagolás; a Parancsok app törtet is adhat: „8432,5”.
  const match = /^(\d{1,3}(?:[ .]\d{3})+|\d+)(?:,\d+|(?<=\d{4})\.\d+)?(?: ?lepes)?$/.exec(text)
  if (!match) return fail('A lépésszámot így írd: lépés 8432')
  const count = Number(match[1]!.replace(/[ .]/g, ''))
  if (count < 1 || count > LIMITS.steps) {
    return fail(`A lépésszám 1 és ${LIMITS.steps} között lehet.`)
  }
  return { ok: true, entry: { type: 'steps', count } }
}

const FOOD_HELP = 'Az ételt így írd: kaja csirkemell, sült 200g vagy kaja 650 kcal 45f 60sz 20zs'
const AMOUNT = String.raw`(${NUMBER})\s*(${AMOUNT_UNITS.join('|')})`
const NAME_THEN_AMOUNT = new RegExp(`^(.*\\S)\\s+${AMOUNT}$`, 'i')
const NAME_JOINED_AMOUNT = new RegExp(`^(.*\\p{L})${AMOUNT}$`, 'iu')
const AMOUNT_THEN_NAME = new RegExp(`^${AMOUNT}\\s+(\\S.*)$`, 'i')

/** A megadott kalória elsőbbséget élvez; név csak akkor jöhet szóba, ha a sor nem így kezdődik. */
function parseFood(text: string, original: string, findFoods: FoodLookup): ParseResult {
  if (!text) return fail(`Hiányzik a kalória vagy az étel. ${FOOD_HELP}`)
  const first = FOOD_ITEM.exec(text)
  if (/\d\s*kcal(?![a-z])/.test(text) || (first && FOOD_UNITS.has(first[2]!))) return parseGivenValues(text)
  return parseNamedFood(original, findFoods)
}

function parseNamedFood(text: string, findFoods: FoodLookup): ParseResult {
  const after = NAME_THEN_AMOUNT.exec(text) ?? NAME_JOINED_AMOUNT.exec(text)
  const before = after ? null : AMOUNT_THEN_NAME.exec(text)
  const name = (after?.[1] ?? before?.[3] ?? text).replace(/[,;:]+$/, '').trim()
  if (!/\p{L}/u.test(name) || new RegExp(`^${AMOUNT}$`, 'i').test(name)) return fail(`Ezt nem értem: „${text}”. ${FOOD_HELP}`)
  const amountText = after ? `${after[2]} ${after[3]}` : before ? `${before[1]} ${before[2]}` : ''

  const found = findFoods(name)
  if (!found.length) {
    // A „tojás 2” végén a szám nem a név része, csak a mértékegység maradt le.
    if (!amountText && /\s\d+(?:[.,]\d+)?$/.test(name)) {
      return fail(`Hiányzik a mértékegység, például: kaja ${name} g vagy kaja ${name} db`)
    }
    return {
      ok: false,
      error: `Nem ismerek ilyen ételt: „${name}”. Vedd fel, vagy írd be a kalóriát: kaja 650 kcal`,
      food: { kind: 'unknown', name, amount: amountText },
    }
  }
  if (found.length > 1) {
    return {
      ok: false,
      error: amountText ? 'Több étel is illik rá. Melyik volt?' : 'Melyik volt, és mennyi? Például: 200 g',
      food: { kind: 'choose', candidates: found, amount: amountText },
    }
  }
  const food = found[0]!
  if (!amountText) return fail(`Hiányzik a mennyiség, például: kaja ${food.name} ${exampleAmount(food)}`)

  const [value, rawUnit] = amountText.split(' ') as [string, string]
  const amount = toNumber(value)
  const unit = rawUnit.toLowerCase() as AmountUnit
  const factor = gramsPerUnit(food, unit)
  if (factor === null) {
    return fail(
      unit === 'db'
        ? `Nem tudom, hány gramm egy darab ebből: ${food.name}. Írd grammban, vagy add meg a darabsúlyt az Ételek oldalon.`
        : `Ezt nem tudom ${unit}-ben számolni: ${food.name}. Írd grammban.`,
    )
  }
  const grams = roundTo(amount * factor, 1)
  if (grams <= 0) return fail('A mennyiség legyen nagyobb 0-nál.')
  if (grams > LIMITS.grams) return fail(`Túl nagy mennyiség: legfeljebb ${LIMITS.grams / 1000} kg lehet.`)

  const scale = (per100: number | null, digits: number) =>
    per100 === null ? null : roundTo((per100 * amount * factor) / 100, digits)
  const values = {
    kcal: scale(food.kcal, 0)!,
    protein: scale(food.protein, 1),
    carbs: scale(food.carbs, 1),
    fat: scale(food.fat, 1),
  }
  return {
    ok: true,
    entry: { type: 'food', ...values, items: [{ foodId: food.id, name: food.name, amount, unit, grams, ...values }] },
  }
}

const roundTo = (value: number, digits: number) => Math.round(value * 10 ** digits) / 10 ** digits

/** Hány gramm egy egység; null, ha ennél az ételnél nem tudható. */
function gramsPerUnit(food: Food, unit: AmountUnit): number | null {
  if (unit === 'db') return food.pieceGrams ?? null
  const metric = { g: 1, dkg: 10, kg: 1000 }
  if (unit in metric) return metric[unit as keyof typeof metric]
  return food.gramsPerMl ? food.gramsPerMl * { ml: 1, dl: 100, l: 1000 }[unit as 'ml' | 'dl' | 'l'] : null
}

const exampleAmount = (food: Food) => (food.pieceGrams ? '2 db' : food.gramsPerMl ? '2 dl' : '200g')

function parseGivenValues(text: string): ParseResult {
  const found: Partial<Record<FoodField, number>> = {}
  let rest = text
  while (rest) {
    const match = FOOD_ITEM.exec(rest)
    const field = match && FOOD_UNITS.get(match[2]!)
    if (!match || !field) {
      return fail(`Ezt nem értem: „${rest}”. Az ételt így írd: kaja 650 kcal 45f 60sz 20zs`)
    }
    if (found[field] !== undefined) return fail(`Kétszer szerepel: ${FIELD_NAMES[field]}.`)

    const value = toNumber(match[1]!)
    const max = field === 'kcal' ? LIMITS.kcal : LIMITS.macro
    if (value > max) return fail(`Túl nagy érték (${FIELD_NAMES[field]}): legfeljebb ${max} lehet.`)

    found[field] = value
    rest = rest.slice(match[0].length)
  }
  if (found.kcal === undefined) return fail('Hiányzik a kalória, például: kaja 650 kcal')
  return {
    ok: true,
    entry: {
      type: 'food',
      kcal: found.kcal,
      protein: found.protein ?? null,
      carbs: found.carbs ?? null,
      fat: found.fat ?? null,
    },
  }
}

const toDisplayName = (name: string) => name.charAt(0).toLocaleUpperCase('hu') + name.slice(1)

/** A név egységes írásmóddal; null, ha a beviteli mező nem fogadná el gyakorlatnak. */
export function toExerciseName(text: string): string | null {
  const result = parseLine(`${text.trim()} 1`)
  if (!result.ok || result.entry.type !== 'workout') return null
  return result.entry.exerciseKey === toExerciseKey(text) ? result.entry.exercise : null
}

function parseWorkout(line: string): ParseResult {
  const match = WORKOUT.exec(line)
  const name = match?.[1]?.trim() ?? ''
  const key = toExerciseKey(name)
  if (!match || key.split(' ').some((word) => NOT_IN_EXERCISE.has(word))) {
    return fail(explainWorkoutError(line))
  }

  const [, , setCount, repsEach, repList, added] = match
  const count = setCount ? Number(setCount) : repList!.split(',').length
  if (count < 1 || count > LIMITS.sets) {
    return fail(`A szettek száma 1 és ${LIMITS.sets} között lehet.`)
  }
  const reps = repsEach
    ? Array.from({ length: count }, () => Number(repsEach))
    : repList!.split(',').map(Number)
  if (reps.some((n) => n < 1 || n > LIMITS.reps)) {
    return fail(`Az ismétlések száma szettenként 1 és ${LIMITS.reps} között lehet.`)
  }
  const addedKg = added ? toNumber(added) : 0
  if (addedKg > LIMITS.addedKg) return fail(`A plusz súly legfeljebb ${LIMITS.addedKg} kg lehet.`)

  return {
    ok: true,
    entry: {
      type: 'workout',
      exercise: toDisplayName(name),
      exerciseKey: key,
      sets: reps.map((n) => ({ reps: n, addedKg })),
    },
  }
}

const hasForbiddenWord = (name: string) =>
  toExerciseKey(name).split(' ').some((word) => NOT_IN_EXERCISE.has(word))

/** A gyakori elírásokra konkrét javaslatot ad, a beírt számokból összerakva. */
function explainWorkoutError(line: string): string {
  return (
    explainMissingFoodWord(line) ??
    explainMixedSets(line) ??
    explainNumberInName(line) ??
    'Ezt nem értem. Az edzést így írd: húzódzkodás 4x8 +10 vagy muscle-up 5,4,3'
  )
}

// Például „csirkemell 200g” vagy „650 kcal”.
function explainMissingFoodWord(line: string): string | null {
  return /\d\s*(?:g|dkg|ml|dl|l|db|kcal)$/i.test(line) ? `Ezt nem értem. Ha étel, írd elé, hogy kaja: kaja ${line}` : null
}

// Például „húzódzkodás 3x8 2x6” vagy „húzódzkodás 4x8 10”.
function explainMixedSets(line: string): string | null {
  const [, name = '', numbers = ''] = /^(\p{L}[^\d+]*?)\s+(\d.*)$/u.exec(line) ?? []
  if (!name || hasForbiddenWord(name)) return null

  // „4x8 10” vagy „4x8 80 kg”: a szám lehet lemaradt + jelű súly.
  const missingPlus = new RegExp(`^(\\d+)\\s*x\\s*(\\d+)\\s+(${NUMBER})\\s*(kg)?$`, 'i').exec(numbers)
  if (missingPlus) {
    const [, count, reps, added, kg] = missingPlus
    const withPlus = `Lehet, hogy lemaradt a + jel: ${name} ${count}x${reps} +${added}`
    const asSets = kg ? null : expandSets(`${count}x${reps} ${added}`)
    return asSets ? `${withPlus}. Ha ez újabb szett: ${name} ${asSets}` : withPlus
  }

  const added = new RegExp(`\\s*\\+\\s*${NUMBER}\\s*(?:kg)?$`, 'i').exec(numbers)?.[0] ?? ''
  const spec = numbers.slice(0, numbers.length - added.length)
  if (!/\dx|\d x/i.test(spec)) return null
  if (/\+\s*\d+(?:[.,]\d+)?(?!\s*x|\d)/i.test(spec)) {
    return 'Egy sorban csak egyféle plusz súly lehet. A más súlyú szetteket írd külön sorba.'
  }
  const sets = expandSets(spec)
  if (!sets) return null
  const weight = added ? ` ${added.trim()}` : ''
  return `Kétféle szettmegadás nem fér egy sorba. Sorold fel a szetteket: ${name} ${sets}${weight}`
}

/** „3x8 2x6” → „8,8,8,6,6”; null, ha nem csak szettek vannak benne. */
function expandSets(spec: string): string | null {
  if (!/^\d+(?:\s*x\s*\d+)?(?:(?:\s*[,;+]\s*|\s+)\d+(?:\s*x\s*\d+)?)+$/i.test(spec)) return null
  const reps: number[] = []
  for (const [, first, each] of spec.matchAll(/(\d+)(?:\s*x\s*(\d+))?/gi)) {
    const count = each ? Number(first) : 1
    const value = Number(each ?? first)
    if (count < 1 || value < 1 || value > LIMITS.reps || reps.length + count > LIMITS.sets) return null
    for (let i = 0; i < count; i++) reps.push(value)
  }
  return reps.join(',')
}

// Például „90 fokos fekvőtámasz 3x8” vagy „húzódzkodás 4 8”.
function explainNumberInName(line: string): string | null {
  const name = /^(.*\S)\s+(?:\d+\s*x\s*\d+|\d+(?:\s*,\s*\d+)*)(?:\s*\+.*)?$/i.exec(line)?.[1]
  if (!name || !/\p{L}{2}/u.test(name) || hasForbiddenWord(name)) return null
  // A „4x8” nem a név része, hanem hibás szettmegadás.
  if (!/\d/.test(name.replace(/\d+\s*x\s*\d+/gi, ''))) return null
  return (
    'A gyakorlat nevében nem lehet számjegy. Írd a számot betűvel (kilencven fokos fekvőtámasz 3x8), ' +
    'vagy lehet, hogy lemaradt a + jel (húzódzkodás 4x8 +10).'
  )
}
