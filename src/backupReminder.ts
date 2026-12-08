// When to nudge you to download a backup. The rule is a pure function (easy to test); the helpers only read and write two
// per-device localStorage keys. Per device on purpose: a backup file is a copy of THIS device's data.
export const REMIND_AFTER_DAYS = 7
export const SNOOZE_HOURS = 24
const MIN_RECORDS = 5 // a brand-new app has nothing worth backing up yet
const DAY = 86_400_000

export const LAST_BACKUP_KEY = 'focus-todo-last-backup'
const SNOOZE_KEY = 'focus-todo-backup-snooze'

const read = (k: string) => { try { return Number(localStorage.getItem(k)) || 0 } catch { return 0 } }
const write = (k: string, v: number) => { try { localStorage.setItem(k, String(v)) } catch { /* storage unavailable: it just will not be remembered */ } }

export const readLastBackup = () => read(LAST_BACKUP_KEY)
export const markBackedUp = (now = Date.now()) => write(LAST_BACKUP_KEY, now)
export const readSnooze = () => read(SNOOZE_KEY)
export const snoozeReminder = (now = Date.now()) => write(SNOOZE_KEY, now + SNOOZE_HOURS * 3_600_000)

/**
 * Should the reminder show?
 *  - `records`: how many tasks plus sessions exist (nothing to lose, nothing to say)
 *  - `last`: when the last backup was downloaded on this device (0 = never)
 *  - `snoozedUntil`: "remind me tomorrow" pressed earlier (0 = not snoozed)
 */
export function backupDue(o: { now: number; records: number; last: number; snoozedUntil: number }): boolean {
  if (o.records < MIN_RECORDS) return false
  if (o.now < o.snoozedUntil) return false
  return o.last === 0 || o.now - o.last >= REMIND_AFTER_DAYS * DAY
}
