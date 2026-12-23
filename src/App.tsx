import { DayView } from './components/DayView'
import { UpdateBanner } from './components/UpdateBanner'
import { useToday } from './hooks/useToday'

export function App() {
  const today = useToday()
  return (
    <div className="app">
      <header>
        <h1>Edzésnapló</h1>
        <UpdateBanner />
      </header>
      <main>
        <DayView today={today} />
      </main>
      <footer>Verzió: {__APP_VERSION__}</footer>
    </div>
  )
}
