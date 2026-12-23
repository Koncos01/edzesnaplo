/** Helyi idő szerinti nap ÉÉÉÉ-HH-NN alakban (nem UTC, hogy éjfél körül se csússzon el). */
export function toLocalDate(moment: Date): string {
  return format(moment.getFullYear(), moment.getMonth() + 1, moment.getDate())
}

const format = (y: number, m: number, d: number) =>
  `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`

// A naptári számolás UTC-ben megy, ahol minden nap 24 órás: az óraátállítás nem zavarja.
function toUtc(date: string): Date {
  const [y = 0, m = 0, d = 0] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

const fromUtc = (utc: Date) => format(utc.getUTCFullYear(), utc.getUTCMonth() + 1, utc.getUTCDate())

/** Igaz, ha valódi naptári nap ÉÉÉÉ-HH-NN alakban (a 2026-02-30 például nem az). */
export function isValidDate(date: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= '1900' && fromUtc(toUtc(date)) === date
}

export function addDays(date: string, days: number): string {
  const utc = toUtc(date)
  utc.setUTCDate(utc.getUTCDate() + days)
  return fromUtc(utc)
}

const dayFormat = new Intl.DateTimeFormat('hu', {
  timeZone: 'UTC', year: 'numeric', month: 'short', day: 'numeric', weekday: 'long',
})

/** Például „2026. dec. 23., szerda”. */
export const formatDay = (date: string) => dayFormat.format(toUtc(date))

const shortFormat = new Intl.DateTimeFormat('hu', { timeZone: 'UTC', month: 'short', day: 'numeric' })

/** Például „dec. 23.” */
export const formatShortDay = (date: string) => shortFormat.format(toUtc(date))

/** Az adott nap hetének hétfője. */
export function mondayOf(date: string): string {
  const sinceMonday = (toUtc(date).getUTCDay() + 6) % 7
  return addDays(date, -sinceMonday)
}
