import { expect, test } from 'vitest'
import { addDays, formatDay, isValidDate, mondayOf, toLocalDate } from './date'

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

test('lapozás hónap- és évhatáron, szökőnapon és óraátállításkor', () => {
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  expect(addDays('2027-01-01', -1)).toBe('2026-12-31')
  expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
  expect(addDays('2026-03-28', 1)).toBe('2026-03-29')
  expect(addDays('2026-03-29', 1)).toBe('2026-03-30')
  expect(addDays('2026-10-25', 1)).toBe('2026-10-26')
})

test('csak valódi nap érvényes', () => {
  expect(isValidDate('2028-02-29')).toBe(true)
  for (const bad of ['', '2026-02-29', '2026-13-01', '2026-1-1', '0000-01-01', 'ma']) {
    expect(isValidDate(bad)).toBe(false)
  }
})

test('magyar dátum a nap nevével', () => {
  expect(formatDay('2026-12-23')).toBe('2026. dec. 23., szerda')
})

test('a hét hétfőn kezdődik, évváltáskor is', () => {
  expect(mondayOf('2026-12-21')).toBe('2026-12-21')
  expect(mondayOf('2026-12-27')).toBe('2026-12-21')
  expect(mondayOf('2026-12-28')).toBe('2026-12-28')
  expect(mondayOf('2027-01-03')).toBe('2026-12-28')
})
