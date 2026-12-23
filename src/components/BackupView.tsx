import { type ChangeEvent, useRef, useState } from 'react'
import { createBackup, readBackup } from '../backup/backup'
import { shareFile } from '../backup/shareFile'
import { formatDay, toLocalDate } from '../date'
import {
  type Entry, type Snapshot, addMissingEntries, countMissing, getAll, getSnapshots, restoreSnapshot, setLastExport,
} from '../db/db'
import { useBackupStatus } from '../hooks/useBackupStatus'
import { useLive } from '../hooks/useLive'

type Message = { kind: 'success' | 'failure'; text: string }
const REASONS: Record<Snapshot['reason'], string> = {
  import: 'import előtt',
  restore: 'visszaállítás előtt',
}

const snapshotTime = new Intl.DateTimeFormat('hu', { dateStyle: 'medium', timeStyle: 'short' })

type Pending = { entries: Entry[]; missing: number }

export function BackupView({ today }: { today: string }) {
  // Előre betöltjük, hogy koppintáskor a megosztás menü azonnal nyílhasson.
  const { data: entries, failed } = useLive('all', () => getAll())
  const { lastExportAt, due } = useBackupStatus(today)
  const [message, setMessage] = useState<Message | null>(null)
  const [pending, setPending] = useState<Pending | null>(null)
  const { data: snapshots } = useLive('snapshots', () => getSnapshots())
  const [chosen, setChosen] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)

  const run = async (work: () => Promise<Message | null>, failure: string) => {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setMessage(null)
    try {
      setMessage(await work())
    } catch (error) {
      console.error(failure, error)
      setMessage({ kind: 'failure', text: failure })
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  const exportAll = () =>
    run(async () => {
      const now = new Date()
      const { name, json } = createBackup(entries ?? [], now)
      const result = await shareFile(name, json)
      if (result === 'cancelled') return { kind: 'failure', text: 'Az exportot megszakítottad, nem készült mentés.' }
      await setLastExport(now.getTime())
      return {
        kind: 'success',
        text: result === 'shared' ? '✓ Az export elkészült.' : '✓ A letöltés elindult.',
      }
    }, 'Nem sikerült az export, próbáld újra.')

  const chooseFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    setPending(null)
    void run(async () => {
      const result = readBackup(await file.text())
      if (!result.ok) return { kind: 'failure', text: `${result.error} A naplód nem változott.` }
      setPending({ entries: result.entries, missing: await countMissing(result.entries) })
      return null
    }, 'Nem sikerült beolvasni a fájlt. A naplód nem változott.')
    // Így ugyanaz a fájl újra kiválasztható.
    event.target.value = ''
  }

  const confirmImport = () =>
    run(async () => {
      if (!pending) return null
      const added = await addMissingEntries(pending.entries)
      setPending(null)
      return { kind: 'success', text: `✓ ${added} bejegyzés bekerült.` }
    }, 'Nem sikerült az import. A naplód nem változott.')

  const confirmRestore = (id: number) =>
    run(async () => {
      const count = await restoreSnapshot(id)
      setChosen(null)
      return { kind: 'success', text: `✓ Visszaállítva: ${count} bejegyzés.` }
    }, 'Nem sikerült a visszaállítás. A naplód nem változott.')

  return (
    <>
      <section className="card backup" aria-label="Exportálás">
        <h2>Biztonsági mentés</h2>
        <p className={due ? 'hint' : undefined}>
          Utolsó export: {lastExportAt === null ? 'még nem volt' : formatDay(toLocalDate(new Date(lastExportAt)))}
        </p>
        {due && <p className="hint">Legalább 7 napja nem készült mentés. Ideje exportálni.</p>}
        <button type="button" className="primary-button" onClick={exportAll} disabled={busy || !entries?.length}>
          Exportálás{entries ? ` (${entries.length} bejegyzés)` : ''}
        </button>
        <p className="note">
          A megosztás menüben válaszd a „Mentés a Fájlokba” lehetőséget. Ha törlöd az appot az iPhone-ról, csak
          ebből a fájlból tudod visszaállítani a naplót.
        </p>
        {failed && <p className="failure">A bejegyzéseket most nem sikerült beolvasni.</p>}
      </section>

      <section className="card backup" aria-label="Importálás">
        <h2>Visszatöltés</h2>
        <label className={`secondary-button file-button${busy ? ' busy' : ''}`}>
          Mentés kiválasztása
          <input type="file" accept=".json,application/json" onChange={chooseFile} disabled={busy} />
        </label>
        {pending && (
          <>
            <p>
              A fájlban <strong>{pending.entries.length} bejegyzés</strong> van.{' '}
              {pending.missing > 0 ? (
                <>
                  Bekerül: <strong>{pending.missing} új</strong>.
                </>
              ) : (
                'Nincs köztük új, nincs mit importálni.'
              )}
              {pending.missing > 0 && pending.missing < pending.entries.length &&
                ` Már megvan, ezért kimarad: ${pending.entries.length - pending.missing}.`}
            </p>
            <div className="button-row">
              {pending.missing > 0 && (
                <button type="button" className="primary-button" onClick={confirmImport} disabled={busy}>
                  Importálás
                </button>
              )}
              <button type="button" className="secondary-button" onClick={() => setPending(null)} disabled={busy}>
                {pending.missing > 0 ? 'Mégse' : 'Rendben'}
              </button>
            </div>
          </>
        )}
        <p className="note">Az import csak a hiányzó bejegyzéseket adja hozzá, a meglévőket nem módosítja.</p>
      </section>

      {!!snapshots?.length && (
        <section className="card backup" aria-label="Pillanatképek">
          <h2>Pillanatképek</h2>
          <p className="note">
            Import és visszaállítás előtt maguktól készülnek, az utolsó 5 marad meg. Csak az iPhone-odon vannak,
            ezért az exportot nem helyettesítik.
          </p>
          {snapshots.map(({ id, createdAt, reason, entries: saved }) => (
            <div key={id} className="snapshot">
              <p>
                <strong>{snapshotTime.format(createdAt)}</strong>
                <br />
                {saved.length} bejegyzés, {REASONS[reason]}
              </p>
              {chosen === id ? (
                <>
                  <p className="hint">
                    A mostani {entries?.length ?? 0} bejegyzés helyére ez a {saved.length} kerül. Előtte a mostaniról
                    is készül pillanatkép.
                  </p>
                  <div className="button-row">
                    <button type="button" className="primary-button" onClick={() => confirmRestore(id)} disabled={busy}>
                      Igen, visszaállítom
                    </button>
                    <button type="button" className="secondary-button" onClick={() => setChosen(null)} disabled={busy}>
                      Mégse
                    </button>
                  </div>
                </>
              ) : (
                <button type="button" className="secondary-button" onClick={() => setChosen(id)} disabled={busy}>
                  Visszaállítás
                </button>
              )}
            </div>
          ))}
        </section>
      )}

      <div aria-live="polite">{message && <p className={message.kind}>{message.text}</p>}</div>
    </>
  )
}
