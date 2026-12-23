import { useEffect, useState } from 'react'
import { type Message, exportDiary } from '../backup/exportDiary'
import { getDiaryData } from '../db/db'
import { useBackupStatus } from '../hooks/useBackupStatus'
import { useLive } from '../hooks/useLive'

/** 7 nap után jelenik meg, és egy koppintással exportál. */
export function BackupReminder({ today }: { today: string }) {
  const { due } = useBackupStatus(today)
  // Előre betöltve, hogy a megosztás menü azonnal nyílhasson.
  const { data } = useLive('all', () => getDiaryData())
  const [message, setMessage] = useState<Message | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (message?.kind !== 'success') return
    const timer = setTimeout(() => setMessage(null), 6000)
    return () => clearTimeout(timer)
  }, [message])

  const exportNow = async () => {
    setBusy(true)
    setMessage(await exportDiary(data!))
    setBusy(false)
  }

  if (!due && !message) return null
  return (
    <div className="reminder-box" aria-live="polite">
      {due && (
        <button type="button" className="secondary-button reminder" onClick={exportNow} disabled={busy || !data}>
          Legalább 7 napja nem készült mentés. Exportálás most
        </button>
      )}
      {message && <p className={message.kind}>{message.text}</p>}
    </div>
  )
}
