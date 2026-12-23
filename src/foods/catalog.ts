import base from '../../data/alapetelek.json'
import lidl from '../../data/lidl.json'
import type { Food } from './food'

/** Az appal érkező ételek. Futás közben nem módosulnak, a javítások a `foods` táblába kerülnek. */
export const BUILT_IN_FOODS: readonly Food[] = [...base, ...lidl.foods]

export const LIDL_SOURCE = lidl.source
