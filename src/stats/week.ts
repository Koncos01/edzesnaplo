import { addDays } from '../date'
import type { Entry } from '../db/db'
import type { WorkoutSet } from '../parser/parseLine'
import { sumFood } from './day'

/** Átlag a kitöltött napokból; a days mutatja, hány napból készült. */
export type Average = { value: number | null; days: number }

export type ExerciseWeek = {
  reps: number
  /** A legtöbb ismétléses szett (egyenlőségnél a nagyobb súly nyer). */
  mostReps: WorkoutSet
  /** A legnagyobb plusz súlyú szett; null, ha nem volt plusz súly. */
  heaviest: WorkoutSet | null
}

export type ExerciseRow = {
  key: string
  name: string
  current: ExerciseWeek | null
  previous: ExerciseWeek | null
}

export type WeekSummary = { kcal: Average; protein: Average; bodyWeight: Average; steps: Average }

export type WeekComparison = {
  /** Folyamatban lévő hét: csak az eddig eltelt napokat hasonlítjuk össze. */
  inProgress: boolean
  /** Az összehasonlított napok száma hétfőtől. */
  comparedDays: number
  current: WeekSummary
  previous: WeekSummary
  exercises: ExerciseRow[]
}

export function compareWeeks(entries: readonly Entry[], monday: string, today: string): WeekComparison {
  const inProgress = today >= monday && today <= addDays(monday, 6)
  const comparedDays = inProgress ? daysBetween(monday, today) + 1 : 7
  // A mai nap ételei és lépései még hiányosak lehetnek, ezért a nap végéig kimaradnak az átlagból.
  const closedDays = inProgress ? comparedDays - 1 : 7
  const previousMonday = addDays(monday, -7)

  const currentSets = collectExercises(entries, monday, comparedDays)
  const previousSets = collectExercises(entries, previousMonday, comparedDays)
  const keys = new Set([...currentSets.keys(), ...previousSets.keys()])

  return {
    inProgress,
    comparedDays,
    current: summarize(entries, monday, comparedDays, closedDays),
    previous: summarize(entries, previousMonday, comparedDays, closedDays),
    exercises: [...keys]
      .map((key) => {
        const current = currentSets.get(key)
        const previous = previousSets.get(key)
        return {
          key,
          name: (current ?? previous)!.name,
          current: current ? best(current.sets) : null,
          previous: previous ? best(previous.sets) : null,
        }
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'hu')),
  }
}

function daysBetween(from: string, to: string): number {
  let days = 0
  while (addDays(from, days) < to) days++
  return days
}

function summarize(entries: readonly Entry[], monday: string, days: number, closedDays: number): WeekSummary {
  const kcal: number[] = []
  const protein: number[] = []
  const bodyWeight: number[] = []
  const steps: number[] = []

  for (let i = 0; i < days; i++) {
    const date = addDays(monday, i)
    const day = entries.filter((e) => e.date === date)

    const food = i < closedDays ? sumFood(day) : null
    if (food) {
      kcal.push(food.kcal)
      // Ha akár egy ételnél hiányzik a fehérje, a napi összeg hamisan alacsony lenne.
      if (food.protein.grams !== null && food.protein.missing === 0) protein.push(food.protein.grams)
    }

    const walked = day.find((e) => e.type === 'steps')
    if (walked && i < closedDays) steps.push(walked.count)

    const weights = day.filter((e) => e.type === 'weight').sort((a, b) => a.createdAt - b.createdAt)
    const last = weights.at(-1)
    if (last) bodyWeight.push(last.kg)
  }
  return { kcal: average(kcal), protein: average(protein), bodyWeight: average(bodyWeight), steps: average(steps) }
}

const average = (values: number[]): Average => ({
  value: values.length ? values.reduce((a, b) => a + b, 0) / values.length : null,
  days: values.length,
})

function collectExercises(entries: readonly Entry[], monday: string, days: number) {
  const end = addDays(monday, days)
  const result = new Map<string, { name: string; sets: WorkoutSet[]; newest: number }>()
  for (const entry of entries) {
    if (entry.type !== 'workout' || entry.date < monday || entry.date >= end) continue
    const found = result.get(entry.exerciseKey)
    if (!found) {
      result.set(entry.exerciseKey, { name: entry.exercise, sets: [...entry.sets], newest: entry.createdAt })
      continue
    }
    found.sets.push(...entry.sets)
    if (entry.createdAt >= found.newest) {
      found.name = entry.exercise
      found.newest = entry.createdAt
    }
  }
  return result
}

function best(sets: WorkoutSet[]): ExerciseWeek {
  const mostReps = sets.reduce((a, b) =>
    b.reps > a.reps || (b.reps === a.reps && b.addedKg > a.addedKg) ? b : a,
  )
  const heaviest = sets.reduce((a, b) =>
    b.addedKg > a.addedKg || (b.addedKg === a.addedKg && b.reps > a.reps) ? b : a,
  )
  return {
    reps: sets.reduce((sum, s) => sum + s.reps, 0),
    mostReps,
    heaviest: heaviest.addedKg > 0 ? heaviest : null,
  }
}
