import { useState } from 'react'
import { useBackupStatus } from '../hooks/useBackupStatus'
import { BackupView } from './BackupView'
import { ExercisesView } from './ExercisesView'
import { FoodsView } from './FoodsView'
import { GoalsView } from './GoalsView'

/** A ritkábban használt oldalak menüje. */
export function MoreView({ today }: { today: string }) {
  const [page, setPage] = useState<'menu' | 'backup' | 'foods' | 'goals' | 'exercises'>('menu')
  const { due } = useBackupStatus(today)

  const open = (next: typeof page) => {
    setPage(next)
    window.scrollTo(0, 0)
  }

  if (page !== 'menu') {
    return (
      <>
        <button type="button" className="secondary-button back-button" onClick={() => open('menu')}>
          ‹ Vissza
        </button>
        {page === 'backup' && <BackupView today={today} />}
        {page === 'exercises' && <ExercisesView today={today} />}
        {page === 'foods' && <FoodsView />}
        {page === 'goals' && <GoalsView />}
      </>
    )
  }
  return (
    <ul className="entry-list" aria-label="Továbbiak">
      <li>
        <button type="button" onClick={() => open('exercises')}>
          <span>
            <strong>Gyakorlatok</strong>
            <br />
            <span className="muted">Előzmények, csúcsok, átnevezés, CSV export</span>
          </span>
        </button>
      </li>
      <li>
        <button type="button" onClick={() => open('foods')}>
          <span>
            <strong>Ételek</strong>
            <br />
            <span className="muted">Keresés, saját étel felvétele, értékek javítása</span>
          </span>
        </button>
      </li>
      <li>
        <button type="button" onClick={() => open('goals')}>
          <span>
            <strong>Célok</strong>
            <br />
            <span className="muted">Napi kalória és fehérje, nem kötelező</span>
          </span>
        </button>
      </li>
      <li>
        <button type="button" onClick={() => open('backup')}>
          <span>
            <strong>Export és visszatöltés</strong>
            <br />
            <span className={due ? 'hint' : 'muted'}>
              {due ? 'Legalább 7 napja nem készült mentés' : 'Biztonsági mentés, import, pillanatképek'}
            </span>
          </span>
        </button>
      </li>
    </ul>
  )
}
