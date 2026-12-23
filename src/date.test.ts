import { expect, test } from 'vitest'
import { toLocalDate } from './date'

test('a tesztek magyar időben futnak', () => {
  expect(new Date(2026, 11, 24).getTimezoneOffset()).toBe(-60)
})

test('éjfél körül is a helyi nap számít', () => {
  // UTC szerint még december 23. van.
  expect(toLocalDate(new Date('2026-12-23T23:05:00Z'))).toBe('2026-12-24')
  expect(toLocalDate(new Date('2026-12-23T22:59:00Z'))).toBe('2026-12-23')
  expect(toLocalDate(new Date('2026-06-30T22:30:00Z'))).toBe('2026-07-01')
  expect(toLocalDate(new Date(2027, 0, 1, 0, 0))).toBe('2027-01-01')
})
