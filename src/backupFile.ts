import { backupFilename, makeBackup } from './backup'
import { markBackedUp } from './backupReminder'
import { useStore } from './store'

export const BACKUP_SCHEMA = 5 // keep in step with `version` in store.ts persist()

/** Downloads a backup file of everything on this device and records the time. Returns the file name. */
export function downloadBackup(): string {
  const s = useStore.getState()
  const b = makeBackup({ projects: s.projects, tasks: s.tasks, sessions: s.sessions, unlocks: s.unlocks, goals: s.goals, settings: s.settings, prefsUpdatedAt: s.prefsUpdatedAt }, BACKUP_SCHEMA)
  const name = backupFilename()
  const url = URL.createObjectURL(new Blob([JSON.stringify(b, null, 1)], { type: 'application/json' }))
  const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 2000)
  markBackedUp()
  return name
}
