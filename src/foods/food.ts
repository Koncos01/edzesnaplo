/** Egy étel tápértékei 100 g-ra. A null azt jelenti: nincs megadva (nem 0 g). */
export type Food = {
  /** Állandó azonosító: `alap:…`, `lidl:<vonalkód>` vagy `sajat:…`. */
  id: string
  name: string
  kcal: number
  protein: number | null
  carbs: number | null
  fat: number | null
  /** Egy darab tömege grammban; csak ennek ismeretében adható meg db. */
  pieceGrams?: number
  /** Folyadék sűrűsége; csak ennek ismeretében adható meg ml, dl és l. 1, ha az értékek 100 ml-re szólnak. */
  gramsPerMl?: number
  aliases?: string[]
  /** Az eredeti, idegen nyelvű terméknév; erre is lehet keresni. */
  originalName?: string
  category?: string
  source?: string
}

/**
 * A felhasználó saját vagy javított étele. Beépített étel azonosítójával annak a helyére lép.
 * A `hidden` egy törölt beépített ételt jelöl, amelyet nem mutatunk.
 */
export type OwnFood = Food & { updatedAt: number; hidden?: true }

export const foodOrigin = (id: string): 'alap' | 'lidl' | 'sajat' =>
  id.startsWith('alap:') ? 'alap' : id.startsWith('lidl:') ? 'lidl' : 'sajat'
