import { QuickEntry } from './components/QuickEntry'
import { UpdateBanner } from './components/UpdateBanner'

export function App() {
  return (
    <div className="app">
      <header>
        <h1>Edzésnapló</h1>
        <UpdateBanner />
      </header>
      <main>
        <QuickEntry />
      </main>
      <footer>Verzió: {__APP_VERSION__}</footer>
    </div>
  )
}
