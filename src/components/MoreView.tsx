import { useState } from 'react'
import { useBackupStatus } from '../hooks/useBackupStatus'
import { BackupView } from './BackupView'

/** A ritkábban használt oldalak menüje. */
export function MoreView({ today }: { today: string }) {
  const [page, setPage] = useState<'menu' | 'backup'>('menu')
  const { due } = useBackupStatus(today)

  const open = (next: typeof page) => {
    setPage(next)
    window.scrollTo(0, 0)
  }

  if (page === 'backup') {
    return (
      <>
        <button type="button" className="secondary-button back-button" onClick={() => open('menu')}>
          ‹ Vissza
        </button>
        <BackupView today={today} />
      </>
    )
  }
  return (
    <ul className="entry-list" aria-label="Továbbiak">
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
