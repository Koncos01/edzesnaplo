import { describe, expect, test } from 'vitest'
import type { Food } from '../foods/food'
import { createFoodIndex } from '../foods/foodIndex'
import { parseLine, toExerciseKey } from './parseLine'

function entry(line: string) {
  const result = parseLine(line)
  if (!result.ok) throw new Error(`„${line}” hibás: ${result.error}`)
  return result.entry
}

function error(line: string) {
  const result = parseLine(line)
  if (result.ok) throw new Error(`„${line}” hibás lenne, de ez lett: ${JSON.stringify(result.entry)}`)
  return result.error
}

/** Edzés röviden: „8,8 +10” */
function sets(line: string) {
  const e = entry(line)
  if (e.type !== 'workout') throw new Error(`„${line}” nem edzés`)
  return e.sets.map((s) => [s.reps, s.addedKg])
}

const food = (kcal: number, protein: number | null, carbs: number | null, fat: number | null) => ({
  type: 'food', kcal, protein, carbs, fat,
})

describe('a négy példasor', () => {
  test('húzódzkodás 4x8 +10', () => {
    const set = { reps: 8, addedKg: 10 }
    expect(entry('húzódzkodás 4x8 +10')).toEqual({
      type: 'workout',
      exercise: 'Húzódzkodás',
      exerciseKey: 'huzodzkodas',
      sets: [set, set, set, set],
    })
  })
  test('muscle-up 5,4,3', () => {
    expect(entry('muscle-up 5,4,3')).toEqual({
      type: 'workout',
      exercise: 'Muscle-up',
      exerciseKey: 'muscle up',
      sets: [5, 4, 3].map((reps) => ({ reps, addedKg: 0 })),
    })
  })
  test('kaja 650 kcal 45f 60sz 20zs', () => {
    expect(entry('kaja 650 kcal 45f 60sz 20zs')).toEqual(food(650, 45, 60, 20))
  })
  test('súly 78,4', () => {
    expect(entry('súly 78,4')).toEqual({ type: 'weight', kg: 78.4 })
  })
})

describe('edzés', () => {
  test.each(['4x8', '4X8', '4×8', '4*8', '4 x 8'])('szorzójel: %s', (spec) => {
    expect(sets(`tolódzkodás ${spec}`)).toEqual([[8, 0], [8, 0], [8, 0], [8, 0]])
  })
  test.each(['+7,5', '+7.5', '+ 7,5 kg', '+7,5kg'])('plusz súly: %s', (added) => {
    expect(sets(`húzódzkodás 2x5 ${added}`)).toEqual([[5, 7.5], [5, 7.5]])
  })
  test('a plusz súly minden felsorolt szettre érvényes', () => {
    expect(sets('húzódzkodás 5,4,3 +10')).toEqual([[5, 10], [4, 10], [3, 10]])
    expect(sets('húzódzkodás 5, 4, 3+10')).toEqual([[5, 10], [4, 10], [3, 10]])
  })
  test('egy szám egy szett, az 5,4 pedig két szett', () => {
    expect(sets('húzódzkodás 8')).toEqual([[8, 0]])
    expect(sets('húzódzkodás 5,4')).toEqual([[5, 0], [4, 0]])
  })
  test('többszavas név, fölösleges szóközökkel', () => {
    expect(entry('  bolgár   guggolás  3x10 ')).toMatchObject({
      exercise: 'Bolgár guggolás',
      exerciseKey: 'bolgar guggolas',
    })
  })
  test('a kaja és a súly szóval kezdődő név is lehet gyakorlat', () => {
    expect(entry('súlyzós evezés 3x10')).toMatchObject({ exerciseKey: 'sulyzos evezes' })
    expect(entry('kajak 3x10')).toMatchObject({ exerciseKey: 'kajak' })
  })
  test('azonos gyakorlat többféle írásmóddal', () => {
    expect(new Set(['Húzódzkodás', 'huzodzkodas', 'HÚZÓDZKODÁS', 'húzódzkodás'.normalize('NFD')].map(toExerciseKey)).size).toBe(1)
    expect(new Set(['muscle-up', 'Muscle up', 'muscle–up'].map(toExerciseKey)).size).toBe(1)
  })
  test('ésszerűtlen számok', () => {
    expect(error('húzódzkodás 0x8')).toContain('szettek száma')
    expect(error('húzódzkodás 999999999x8')).toContain('szettek száma')
    expect(error('húzódzkodás 5,0')).toContain('ismétlések száma')
    expect(error('húzódzkodás 4x8 +5000')).toContain('plusz súly')
  })
})

describe('kaja', () => {
  test('a meg nem adott makró hiányzó adat, a 0 pedig valódi nulla', () => {
    expect(entry('kaja 650 kcal')).toEqual(food(650, null, null, null))
    expect(entry('kaja 650 kcal 60sz')).toEqual(food(650, null, 60, null))
    expect(entry('kaja 100 kcal 0f')).toEqual(food(100, 0, null, null))
  })
  test('tetszőleges sorrend és írásmód', () => {
    const expected = food(650, 45.5, 60, 20)
    expect(entry('kaja 20zs 60sz 45,5f 650kcal')).toEqual(expected)
    expect(entry('Kaja 650 KCAL, 45.5 g fehérje, 60 g szénhidrát, 20 g zsír')).toEqual(expected)
    expect(entry('kaja 650kcal 45,5feherje 60szenhidrat 20zsir')).toEqual(expected)
  })
  test('hibás sorok', () => {
    expect(error('kaja')).toContain('Hiányzik a kalória')
    expect(error('kaja 45f')).toContain('Hiányzik a kalória')
    expect(error('kaja 650')).toContain('„650”')
    expect(error('kaja 650 kcal 45x')).toContain('„45x”')
    expect(error('kaja csirke 650 kcal')).toContain('„csirke 650 kcal”')
    expect(error('kaja 650 kcal 45f 30f')).toContain('Kétszer szerepel: fehérje')
    expect(error('kaja 65000 kcal')).toContain('Túl nagy érték')
  })
})

describe('testsúly', () => {
  test.each(['suly 78,4', 'Súly 78.4 kg', 'SÚLY 78,4kg', 'testsúly 78,4'])('%s', (line) => {
    expect(entry(line)).toEqual({ type: 'weight', kg: 78.4 })
  })
  test.each(['súly', 'súly sok', 'súly 78,4,2', 'súly 7', 'súly 784'])('hibás: %s', (line) => {
    expect(error(line)).toMatch(/testsúly/i)
  })
})

describe('amit nem ért, azt nem találgatja', () => {
  test.each([
    'húzódzkodás', 'húzódzkodás 4x', 'húzódzkodás x 8',
    'húzódzkodás 4x8 +', 'húzódzkodás 5,4,', 'húzódzkodás 5.4',
    'húzódzkodás -5', 'plank 60 mp', '4x8', '650 kcal', 'kcal 650', 'asdf', '???',
  ])('%s', (line) => {
    expect(error(line)).toContain('Ezt nem értem')
  })
  test.each(['', '   '])('üres sor', (line) => {
    expect(error(line)).toContain('Írj be egy sort')
  })
})

describe('segítő hibaüzenetek', () => {
  test.each(['90 fokos fekvőtámasz 3x8', 'húzódzkodás 4 8', 'fekvőtámasz 90 fokos 3x8 +5'])(
    'szám a névben: %s',
    (line) => {
      expect(error(line)).toContain('Írd a számot betűvel')
      expect(error(line)).toContain('lemaradt a + jel')
    },
  )
  test('a javasolt, betűvel írt név valóban működik', () => {
    expect(entry('kilencven fokos fekvőtámasz 3x8')).toMatchObject({ type: 'workout' })
  })
  test.each([
    ['húzódzkodás 3x8 2x6', 'húzódzkodás 8,8,8,6,6'],
    ['húzódzkodás 3x8, 2x6', 'húzódzkodás 8,8,8,6,6'],
    ['húzódzkodás 3x8 + 2x6', 'húzódzkodás 8,8,8,6,6'],
    ['húzódzkodás 3×8 6,6,5', 'húzódzkodás 8,8,8,6,6,5'],
    ['húzódzkodás 3x8,6', 'húzódzkodás 8,8,8,6'],
    ['bolgár guggolás 3x8 2x6 +7,5 kg', 'bolgár guggolás 8,8,8,6,6 +7,5 kg'],
  ])('kétféle szettmegadás: %s', (line, suggestion) => {
    expect(error(line)).toContain('Kétféle szettmegadás')
    expect(error(line).endsWith(': ' + suggestion)).toBe(true)
    expect(entry(suggestion)).toMatchObject({ type: 'workout' })
  })
  test('lemaradt + jel a szettek után', () => {
    expect(error('húzódzkodás 4x8 10')).toBe(
      'Lehet, hogy lemaradt a + jel: húzódzkodás 4x8 +10. Ha ez újabb szett: húzódzkodás 8,8,8,8,10',
    )
    // A „6,6” lehet 6,6 kg és két újabb szett is: mindkettőt felajánlja.
    expect(error('húzódzkodás 3x8 6,6')).toBe(
      'Lehet, hogy lemaradt a + jel: húzódzkodás 3x8 +6,6. Ha ez újabb szett: húzódzkodás 8,8,8,6,6',
    )
    expect(error('fekvenyomás 4x8 82,5 kg')).toBe('Lehet, hogy lemaradt a + jel: fekvenyomás 4x8 +82,5')
  })
  test('kétféle plusz súlyra nem ad félrevezető javaslatot', () => {
    expect(error('húzódzkodás 3x8 +10 2x6')).toContain('külön sorba')
    expect(error('húzódzkodás 3x8 +10 2x6 +5')).toContain('külön sorba')
    expect(error('húzódzkodás 4x8 +7,5,3')).toContain('külön sorba')
  })
  test('óriási számoktól sem akad el', () => {
    expect(error('húzódzkodás 999999999x8 2x6')).toContain('Ezt nem értem')
  })
})

describe('kaja névből és mennyiségből', () => {
  const foods: Food[] = [
    { id: 'mell', name: 'csirkemell, sült', kcal: 165, protein: 31.02, carbs: 0, fat: 3.57 },
    { id: 'tojas', name: 'tojás, nyers', kcal: 143, protein: 12.56, carbs: 0.72, fat: 9.51, pieceGrams: 50 },
    { id: 'tej', name: 'tej 2,8%', kcal: 56, protein: 3, carbs: 4.7, fat: 2.8, gramsPerMl: 1.03 },
    { id: 'suti', name: 'süti', kcal: 400, protein: null, carbs: 50, fat: null },
  ]
  const index = createFoodIndex(foods)
  const parse = (line: string) => parseLine(line, index.match)

  test('grammból számol, és eltárolja a tételt', () => {
    const values = { kcal: 330, protein: 62, carbs: 0, fat: 7.1 }
    expect(parse('kaja csirkemell, sült 200g')).toEqual({
      ok: true,
      entry: {
        type: 'food', ...values,
        items: [{ foodId: 'mell', name: 'csirkemell, sült', amount: 200, unit: 'g', grams: 200, ...values }],
      },
    })
  })

  test.each([
    ['kaja csirkemell 200 g', 330],
    ['Kaja CSIRKEMELL200G', 330],
    ['kaja 200g csirkemell', 330],
    ['kaja 20 dkg csirkemell', 330],
    ['kaja csirkemell 0,2 kg', 330],
    ['kaja tojás 2 db', 143],
    ['kaja 2 db tojás', 143],
    ['kaja tej 2,8% 2 dl', 115],
    ['kaja tej 2,8% 200ml', 115],
    ['kaja tej 2,8% 0,2 l', 115],
    ['kaja tej 2,8% 100g', 56],
  ])('%s', (line, kcal) => {
    expect(parse(line)).toMatchObject({ ok: true, entry: { kcal } })
  })

  test('a hiányzó makró hiányzó marad, nem 0', () => {
    expect(parse('kaja süti 50g')).toMatchObject({ entry: { kcal: 200, protein: null, carbs: 25, fat: null } })
  })

  test('a megadott kalória elsőbbséget élvez', () => {
    expect(parse('kaja 650 kcal 45f')).toEqual({ ok: true, entry: { type: 'food', kcal: 650, protein: 45, carbs: null, fat: null } })
  })

  test('több találatnál választani kell', () => {
    const more = createFoodIndex([...foods, { ...foods[0]!, id: 'nyers', name: 'csirkemell, nyers' }])
    const result = parseLine('kaja csirkemell 200g', more.match)
    expect(result).toMatchObject({ ok: false, food: { kind: 'choose', amount: '200 g' } })
    expect(parseLine('kaja csirkemell, nyers 200g', more.match).ok).toBe(true)
  })

  test('ismeretlen ételt nem találgat', () => {
    expect(parse('kaja Túrós Lepény 150g')).toMatchObject({
      ok: false, food: { kind: 'unknown', name: 'Túrós Lepény', amount: '150 g' },
    })
  })

  test.each([
    ['kaja csirkemell', 'Hiányzik a mennyiség'],
    ['kaja valami 2', 'Hiányzik a mértékegység'],
    ['kaja csirkemell 2 db', 'hány gramm egy darab'],
    ['kaja csirkemell 2 dl', 'dl-ben'],
    ['kaja csirkemell 0 g', 'nagyobb 0-nál'],
    ['kaja csirkemell 200 kg', 'legfeljebb 10 kg'],
    ['kaja 200 g', 'Ezt nem értem'],
    ['csirkemell 200g', 'kaja csirkemell 200g'],
  ])('%s → %s', (line, message) => {
    const result = parse(line)
    expect(!result.ok && result.error).toContain(message)
  })
})

describe('lépésszám', () => {
  test.each([
    ['lépés 8432', 8432], ['Lépés: 8432', 8432], ['lépésszám 8 432', 8432], ['lepes 8.432', 8432],
    ['lépés 12\u00a0345', 12345], ['lépés 8432,7', 8432], ['lépés 8432.123456', 8432], ['lépések 950', 950],
    ['lépés 8432 lépés', 8432],
  ])('%s', (line, count) => {
    expect(parseLine(line)).toEqual({ ok: true, entry: { type: 'steps', count } })
  })
  test.each([['lépés', 'így írd'], ['lépés 0', '1 és'], ['lépés 999999', '1 és'], ['lépés 84 32', 'így írd']])(
    '%s nem menthető', (line, message) => {
      const result = parseLine(line)
      expect(!result.ok && result.error).toContain(message)
    },
  )
  test('más gyakorlat neve is kezdődhet így', () => {
    expect(parseLine('lépcsőzés 3x10')).toMatchObject({ entry: { exercise: 'Lépcsőzés' } })
    expect(parseLine('lépés oldalra 3x10')).toMatchObject({ entry: { exercise: 'Lépés oldalra' } })
  })
})
