import { useEffect, useState } from 'react'
import { type Message, exportEntries } from '../backup/exportEntries'
import { type Entry, getAll } from '../db/db'
import { ErrorBoundary } from './ErrorBoundary'
import { UpdateBanner } from './UpdateBanner'

/** Szándékosan egyszerű, és nem használja a többi képernyőt, hogy velük együtt ne romoljon el. */
export function ErrorScreen() {
  const [entries, setEntries] = useState<Entry[]>()
  const [message, setMessage] = useState<Message | null>(null)

  useEffect(() => {
    getAll().then(setEntries, (error: unknown) => {
      console.error('Sikertelen olvasás:', error)
      setMessage({ kind: 'failure', text: 'A bejegyzéseket most nem sikerült beolvasni.' })
    })
  }, [])

  return (
    <div className="app">
      <header>
        <h1>Edzésnapló</h1>
        {/* Egy javított kiadásra innen is át lehet váltani. */}
        <ErrorBoundary fallback={null}>
          <UpdateBanner />
        </ErrorBoundary>
      </header>
      <main>
        <section className="card backup" role="alert">
          <h2>Hiba történt</h2>
          <p>Az app elakadt. Az elmentett bejegyzéseid ettől nem vesztek el.</p>
          <button type="button" className="primary-button" onClick={() => window.location.reload()}>
            Újratöltés
          </button>
          <button
            type="button"
            className="secondary-button"
            disabled={!entries?.length}
            onClick={() => void exportEntries(entries!).then(setMessage)}
          >
            Exportálás{entries ? ` (${entries.length} bejegyzés)` : ''}
          </button>
          {message && <p className={message.kind}>{message.text}</p>}
          <p className="note">Ha újratöltés után is ezt látod, készíts exportot. Az appot ne töröld.</p>
        </section>
      </main>
      <footer>Verzió: {__APP_VERSION__}</footer>
    </div>
  )
}
