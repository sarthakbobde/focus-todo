import { useEffect, useState } from 'react'
import { backupDue, readLastBackup, readSnooze, snoozeReminder } from '../backupReminder'
import { downloadBackup } from '../backupFile'
import { useStore } from '../store'

/** A slim banner when the last backup is a week old (or there never was one). Re-checked on focus and every hour. */
export function BackupReminder() {
  const records = useStore((s) => s.tasks.filter((t) => !t.deleted).length + s.sessions.filter((x) => !x.deleted).length)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const bump = () => setTick((n) => n + 1)
    const id = setInterval(bump, 3_600_000)
    document.addEventListener('visibilitychange', bump)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', bump) }
  }, [])
  const last = readLastBackup() // read every render: it is cheap, and it changes outside React (the Settings panel)
  void tick
  if (!backupDue({ now: Date.now(), records, last, snoozedUntil: readSnooze() })) return null
  const days = last ? Math.floor((Date.now() - last) / 86_400_000) : 0
  return (
    <div className="backup-reminder" role="status" data-testid="backup-reminder">
      <span>💾 {last ? `Your last backup was ${days} days ago.` : 'You have never made a backup.'} A copy outside this device keeps your progress safe.</span>
      <button className="primary" onClick={() => { downloadBackup(); setTick((n) => n + 1) }}>Download backup</button>
      <button onClick={() => { snoozeReminder(); setTick((n) => n + 1) }}>Tomorrow</button>
    </div>
  )
}
