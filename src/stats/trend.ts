import { addDays, mondayOf } from '../date'
import type { Entry } from '../db/db'
import { type WeekSummary, compareWeeks } from './week'

export const TREND_WEEKS = 12

export type TrendWeek = WeekSummary & { monday: string; inProgress: boolean }

/** Az utolsó 12 hét napi átlagai, a legrégebbi elöl. Adat nélküli hétnél az érték null. */
export function weeklyTrend(entries: readonly Entry[], today: string): TrendWeek[] {
  const thisMonday = mondayOf(today)
  return Array.from({ length: TREND_WEEKS }, (_, i) => {
    const monday = addDays(thisMonday, (i - TREND_WEEKS + 1) * 7)
    const { current, inProgress } = compareWeeks(entries, monday, today)
    return { monday, inProgress, ...current }
  })
}

export const trendStart = (today: string) => addDays(mondayOf(today), (1 - TREND_WEEKS) * 7)
