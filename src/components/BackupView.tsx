import { type ChangeEvent, useRef, useState } from 'react'
import { readBackup } from '../backup/backup'
import { type Message, exportDiary } from '../backup/exportDiary'
import { formatDay, toLocalDate } from '../date'
import {
  type DiaryData, type Snapshot, addMissing, findMissing, getDiaryData, getSnapshots, restoreSnapshot,
} from '../db/db'
import { useBackupStatus } from '../hooks/useBackupStatus'
import { useLive } from '../hooks/useLive'

const REASONS: Record<Snapshot['reason'], string> = {
  import: 'import előtt',
  restore: 'visszaállítás előtt',
  rename: 'gyakorlat átnevezése előtt',
}

const snapshotTime = new Intl.DateTimeFormat('hu', { dateStyle: 'medium', timeStyle: 'short' })

type Pending = { data: DiaryData; missing: DiaryData }

const goalCount = ({ goals = {} }: DiaryData) => Object.keys(goals).length
const size = (data: DiaryData) => data.entries.length + data.foods.length + goalCount(data)

/** Például „12 bejegyzés, 3 saját étel, 2 cél”; ami nincs, azt nem említi. */
const describeSize = (data: DiaryData) =>
  [
    `${data.entries.length} bejegyzés`,
    data.foods.length > 0 && `${data.foods.length} saját étel`,
    goalCount(data) > 0 && `${goalCount(data)} cél`,
  ]
    .filter(Boolean)
    .join(', ')

export function BackupView({ today }: { today: string }) {
  // Előre betöltjük, hogy koppintáskor a megosztás menü azonnal nyílhasson.
  const { data, failed } = useLive('all', () => getDiaryData())
  const entries = data?.entries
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

  const exportAll = () => run(() => exportDiary(data!), 'Nem sikerült az export, próbáld újra.')

  const chooseFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    setPending(null)
    void run(async () => {
      const result = readBackup(await file.text())
      if (!result.ok) return { kind: 'failure', text: `${result.error} A naplód nem változott.` }
      setPending({ data: result.data, missing: await findMissing(result.data) })
      return null
    }, 'Nem sikerült beolvasni a fájlt. A naplód nem változott.')
    // Így ugyanaz a fájl újra kiválasztható.
    event.target.value = ''
  }

  const confirmImport = () =>
    run(async () => {
      if (!pending) return null
      const added = await addMissing(pending.data)
      setPending(null)
      return { kind: 'success', text: `✓ ${describeSize(added)} bekerült.` }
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
        <button type="button" className="primary-button" onClick={exportAll} disabled={busy || !data || size(data) === 0}>
          Exportálás{data ? ` (${describeSize(data)})` : ''}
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
              A fájlban <strong>{describeSize(pending.data)}</strong> van.{' '}
              {size(pending.missing) > 0 ? (
                <>
                  Bekerül: <strong>{describeSize(pending.missing)}</strong>.
                </>
              ) : (
                'Nincs köztük új, nincs mit importálni.'
              )}
              {size(pending.missing) > 0 && size(pending.missing) < size(pending.data) &&
                ` Már megvan, ezért kimarad: ${size(pending.data) - size(pending.missing)}.`}
            </p>
            <div className="button-row">
              {size(pending.missing) > 0 && (
                <button type="button" className="primary-button" onClick={confirmImport} disabled={busy}>
                  Importálás
                </button>
              )}
              <button type="button" className="secondary-button" onClick={() => setPending(null)} disabled={busy}>
                {size(pending.missing) > 0 ? 'Mégse' : 'Rendben'}
              </button>
            </div>
          </>
        )}
        <p className="note">Az import csak a hiányzó bejegyzéseket, ételeket és célokat adja hozzá, a meglévőket nem módosítja.</p>
      </section>

      {!!snapshots?.length && (
        <section className="card backup" aria-label="Pillanatképek">
          <h2>Pillanatképek</h2>
          <p className="note">
            Import, visszaállítás és gyakorlat átnevezése előtt maguktól készülnek, az utolsó 5 marad meg. Csak az iPhone-odon vannak,
            ezért az exportot nem helyettesítik.
          </p>
          {snapshots.map(({ id, createdAt, reason, entries: saved, foods }) => (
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
                    is készül pillanatkép.{' '}
                    {foods
                      ? 'A saját ételeid is a pillanatkép állapotára állnak vissza.'
                      : 'A saját ételeid nem változnak.'}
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

      <div className="message-bar" aria-live="polite">{message && <p className={message.kind}>{message.text}</p>}</div>
    </>
  )
}
