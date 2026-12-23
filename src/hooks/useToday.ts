import { useEffect, useState } from 'react'
import { toLocalDate } from '../date'

/** A mai nap. Akkor is vált, ha az app éjfélkor nyitva vagy a háttérben volt. */
export function useToday(): string {
  const [today, setToday] = useState(() => toLocalDate(new Date()))
  useEffect(() => {
    const refresh = () => setToday(toLocalDate(new Date()))
    const timer = setInterval(refresh, 30_000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  return today
}
