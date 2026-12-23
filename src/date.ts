/** Helyi idő szerinti nap ÉÉÉÉ-HH-NN alakban (nem UTC, hogy éjfél körül se csússzon el). */
export function toLocalDate(moment: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${moment.getFullYear()}-${pad(moment.getMonth() + 1)}-${pad(moment.getDate())}`
}
