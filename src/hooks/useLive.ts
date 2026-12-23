import { liveQuery } from 'dexie'
import { useEffect, useRef, useState } from 'react'

type Live<T> = { data?: T; failed: boolean }

/**
 * Adatbázis-lekérdezés, amely minden változás után magától frissül.
 * A `key` változásakor (pl. másik nap) újraindul, és nem mutat régi adatot.
 */
export function useLive<T>(key: string, query: () => Promise<T>): Live<T> {
  const [state, setState] = useState<Live<T> & { key: string }>({ key, failed: false })
  const queryRef = useRef(query)
  queryRef.current = query

  useEffect(() => {
    const current = queryRef.current
    const subscription = liveQuery(current).subscribe({
      next: (data) => setState({ key, data, failed: false }),
      error: (error) => {
        console.error('Sikertelen olvasás:', error)
        setState({ key, failed: true })
      },
    })
    return () => subscription.unsubscribe()
  }, [key])

  return state.key === key ? state : { failed: false }
}
