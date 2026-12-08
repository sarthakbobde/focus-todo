import { describe, expect, it } from 'vitest'
import { REMIND_AFTER_DAYS, backupDue } from './backupReminder'

const DAY = 86_400_000, now = 1_800_000_000_000
const base = { now, records: 50, last: 0, snoozedUntil: 0 }

describe('backup reminder', () => {
  it('stays quiet while there is hardly any data', () => { expect(backupDue({ ...base, records: 2 })).toBe(false) })
  it('asks when you have data and never backed up', () => { expect(backupDue(base)).toBe(true) })
  it('stays quiet for a week after a backup, then asks', () => {
    expect(backupDue({ ...base, last: now - 3 * DAY })).toBe(false)
    expect(backupDue({ ...base, last: now - (REMIND_AFTER_DAYS * DAY - 1) })).toBe(false)
    expect(backupDue({ ...base, last: now - REMIND_AFTER_DAYS * DAY })).toBe(true)
  })
  it('honours "tomorrow" until the snooze runs out', () => {
    expect(backupDue({ ...base, snoozedUntil: now + 1000 })).toBe(false)
    expect(backupDue({ ...base, snoozedUntil: now - 1 })).toBe(true)
  })
})
