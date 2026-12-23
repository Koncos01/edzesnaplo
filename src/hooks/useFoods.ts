import { useMemo } from 'react'
import { getFoodUsage, getOwnFoods } from '../db/db'
import { BUILT_IN_FOODS } from '../foods/catalog'
import { type FoodIndex, createFoodIndex } from '../foods/foodIndex'
import { useLive } from './useLive'

/** A beépített és a saját ételek kereshető listája; minden változás után frissül. */
export function useFoods(): FoodIndex {
  const { data: own } = useLive('foods', () => getOwnFoods())
  const { data: usedAt } = useLive('food-usage', () => getFoodUsage())
  return useMemo(() => createFoodIndex(BUILT_IN_FOODS, own, usedAt), [own, usedAt])
}
