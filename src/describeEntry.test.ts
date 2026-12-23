import { expect, test } from 'vitest'
import { describeEntry } from './describeEntry'
import { parseLine } from './parser/parseLine'

test.each([
  ['húzódzkodás 4x8 +10', 'Húzódzkodás', '4 szett × 8 ismétlés, +10 kg'],
  ['húzódzkodás 5,4 +7,5', 'Húzódzkodás', '2 szett: 5, 4 ismétlés, +7,5 kg'],
  ['muscle-up 5,4,3', 'Muscle-up', '3 szett: 5, 4, 3 ismétlés'],
  ['kaja 1650 kcal 45f 60sz 20zs', 'Kaja', '1650 kcal, 45 g fehérje, 60 g szénhidrát, 20 g zsír'],
  ['kaja 650 kcal 0f', 'Kaja', '650 kcal, 0 g fehérje (nincs megadva: szénhidrát, zsír)'],
  ['súly 78,4', 'Testsúly', '78,4 kg'],
])('%s', (line, title, detail) => {
  const result = parseLine(line)
  expect(result.ok && describeEntry(result.entry)).toEqual({ title, detail })
})
