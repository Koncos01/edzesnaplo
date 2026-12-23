import { type Entry, setLastExport } from '../db/db'
import { createBackup } from './backup'
import { shareFile } from './shareFile'

export type Message = { kind: 'success' | 'failure'; text: string }

/** Közvetlenül a koppintásból kell hívni, már betöltött bejegyzésekkel (lásd shareFile). */
export async function exportEntries(entries: readonly Entry[]): Promise<Message> {
  try {
    const now = new Date()
    const { name, json } = createBackup(entries, now)
    const result = await shareFile(name, json)
    if (result === 'cancelled') {
      return { kind: 'failure', text: 'Az exportot megszakítottad, nem készült mentés.' }
    }
    await setLastExport(now.getTime())
    return { kind: 'success', text: result === 'shared' ? '✓ Az export elkészült.' : '✓ A letöltés elindult.' }
  } catch (error) {
    console.error('Sikertelen export:', error)
    return { kind: 'failure', text: 'Nem sikerült az export, próbáld újra.' }
  }
}
