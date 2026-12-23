import { useState } from 'react'
import { BackupView } from './components/BackupView'
import { DayView } from './components/DayView'
import { UpdateBanner } from './components/UpdateBanner'
import { WeekView } from './components/WeekView'
import { useBackupStatus } from './hooks/useBackupStatus'
import { useToday } from './hooks/useToday'

const TABS = [
  ['day', 'Nap'],
  ['week', 'Hét'],
  ['backup', 'Export'],
] as const

type Tab = (typeof TABS)[number][0]

export function App() {
  const today = useToday()
  const { due } = useBackupStatus(today)
  const [tab, setTab] = useState<Tab>('day')

  const openTab = (next: Tab) => {
    setTab(next)
    window.scrollTo(0, 0)
  }

  return (
    <div className="app">
      <header>
        <h1>Edzésnapló</h1>
        <UpdateBanner />
      </header>
      <main>
        {/* A napi nézetet csak elrejtjük, hogy a félbehagyott sor fülváltáskor is megmaradjon. */}
        <div hidden={tab !== 'day'}>
          <DayView today={today} />
          {due && (
            <button type="button" className="secondary-button reminder" onClick={() => openTab('backup')}>
              Legalább 7 napja nem készült mentés. Exportálás ›
            </button>
          )}
        </div>
        {tab === 'week' && <WeekView today={today} />}
        {tab === 'backup' && <BackupView today={today} />}
      </main>
      <footer>Verzió: {__APP_VERSION__}</footer>
      <nav className="tab-bar" aria-label="Nézetek">
        {TABS.map(([id, name]) => (
          <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} onClick={() => openTab(id)}>
            {name}
            {id === 'backup' && due && <span className="badge" aria-label="mentés esedékes" />}
          </button>
        ))}
      </nav>
    </div>
  )
}
