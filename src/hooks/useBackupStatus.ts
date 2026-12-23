import { isBackupDue } from '../backup/backup'
import { getBackupInfo } from '../db/db'
import { useLive } from './useLive'

export function useBackupStatus(today: string) {
  const { data } = useLive('backup-info', () => getBackupInfo())
  return {
    lastExportAt: data?.lastExportAt ?? null,
    due: !!data && isBackupDue(data.lastExportAt, data.firstEntryAt, today),
  }
}
