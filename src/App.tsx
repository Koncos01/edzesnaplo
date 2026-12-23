import { useState } from 'react'
import { DayView } from './components/DayView'
import { UpdateBanner } from './components/UpdateBanner'
import { WeekView } from './components/WeekView'
import { useToday } from './hooks/useToday'

const TABS = [
  ['day', 'Nap'],
  ['week', 'Hét'],
] as const

type Tab = (typeof TABS)[number][0]

export function App() {
  const today = useToday()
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
        </div>
        {tab === 'week' && <WeekView today={today} />}
      </main>
      <footer>Verzió: {__APP_VERSION__}</footer>
      <nav className="tab-bar" aria-label="Nézetek">
        {TABS.map(([id, name]) => (
          <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} onClick={() => openTab(id)}>
            {name}
          </button>
        ))}
      </nav>
    </div>
  )
}
