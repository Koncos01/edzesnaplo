import { useEffect, useState } from 'react'
import { type Message, exportDiary } from '../backup/exportDiary'
import { type DiaryData, getDiaryData } from '../db/db'
import { ErrorBoundary } from './ErrorBoundary'
import { UpdateBanner } from './UpdateBanner'

/** Szándékosan egyszerű, és nem használja a többi képernyőt, hogy velük együtt ne romoljon el. */
export function ErrorScreen() {
  const [data, setData] = useState<DiaryData>()
  const [message, setMessage] = useState<Message | null>(null)

  useEffect(() => {
    getDiaryData().then(setData, (error: unknown) => {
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
            disabled={!data || (!data.entries.length && !data.foods.length)}
            onClick={() => void exportDiary(data!).then(setMessage)}
          >
            Exportálás{data ? ` (${data.entries.length} bejegyzés)` : ''}
          </button>
          {message && <p className={message.kind}>{message.text}</p>}
          <p className="note">Ha újratöltés után is ezt látod, készíts exportot. Az appot ne töröld.</p>
        </section>
      </main>
      <footer>Verzió: {__APP_VERSION__}</footer>
    </div>
  )
}
