import { addDays, mondayOf } from '../date'
import type { Entry } from '../db/db'
import type { WorkoutEntry, WorkoutSet } from '../parser/parseLine'
import { TREND_WEEKS, trendStart } from './trend'

export type Workout = Entry & WorkoutEntry

export type Best = WorkoutSet & { date: string }

export type ExerciseHistory = {
  key: string
  /** A legfrissebb bejegyzésben használt írásmód. */
  name: string
  /** A legfrissebb elöl. */
  workouts: Workout[]
  /** A legtöbb ismétléses szett. Egyenlőségnél a nagyobb súly, utána a korábbi nap számít. */
  mostReps: Best
  /** A legnagyobb plusz súlyú szett; null, ha soha nem volt plusz súly. */
  heaviest: Best | null
  /** A legtöbb ismétlés egy nap alatt. */
  bestDay: { reps: number; date: string }
}

export const totalReps = (sets: readonly WorkoutSet[]) => sets.reduce((sum, set) => sum + set.reps, 0)

/** Gyakorlatonként az összes edzés, a legutóbb végzett gyakorlat elöl. */
export function groupExercises(entries: readonly Entry[]): ExerciseHistory[] {
  const workouts = entries
    .filter((e): e is Workout => e.type === 'workout')
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
  const groups = new Map<string, Workout[]>()
  for (const workout of workouts) {
    const group = groups.get(workout.exerciseKey)
    if (group) group.push(workout)
    else groups.set(workout.exerciseKey, [workout])
  }

  return [...groups].map(([key, group]) => {
    // A legrégebbitől haladunk, így egyenlőségnél az első alkalom marad a csúcs.
    const sets = [...group].reverse().flatMap((w) => w.sets.map((set) => ({ ...set, date: w.date })))
    const heaviest = sets.reduce((a, b) =>
      b.addedKg > a.addedKg || (b.addedKg === a.addedKg && b.reps > a.reps) ? b : a,
    )
    const days = new Map<string, number>()
    for (const set of sets) days.set(set.date, (days.get(set.date) ?? 0) + set.reps)
    const [date, reps] = [...days].reduce((a, b) => (b[1] > a[1] ? b : a))
    return {
      key,
      name: group.reduce((a, b) => (b.createdAt > a.createdAt ? b : a)).exercise,
      workouts: group,
      mostReps: sets.reduce((a, b) => (b.reps > a.reps || (b.reps === a.reps && b.addedKg > a.addedKg) ? b : a)),
      heaviest: heaviest.addedKg > 0 ? heaviest : null,
      bestDay: { date, reps },
    }
  })
}

/** Az utolsó 12 hét összes ismétlése. Edzés nélküli hétnél az érték null. */
export function weeklyReps(workouts: readonly Workout[], today: string) {
  const start = trendStart(today)
  return Array.from({ length: TREND_WEEKS }, (_, i) => {
    const monday = addDays(start, i * 7)
    const week = workouts.filter((w) => mondayOf(w.date) === monday)
    return {
      monday,
      inProgress: monday === mondayOf(today),
      average: {
        value: week.length ? week.reduce((sum, w) => sum + totalReps(w.sets), 0) : null,
        days: new Set(week.map((w) => w.date)).size,
      },
    }
  })
}
