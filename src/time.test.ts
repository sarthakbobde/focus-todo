import { describe, expect, it } from 'vitest'
import { addDays, dayKey, lastDays } from './time'

describe('time', () => {
  it('groups by the user-local day, not UTC', () => {
    const ts = Date.parse('2026-01-01T23:30:00Z')
    expect(dayKey(ts, 'UTC')).toBe('2026-01-01')
    expect(dayKey(ts, 'Asia/Kolkata')).toBe('2026-01-02') // 05:00 next day there
    expect(dayKey(ts, 'America/Los_Angeles')).toBe('2026-01-01')
  })

  it('addDays crosses month and year boundaries', () => {
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  })

  it('lastDays has no gaps or repeats across a DST change', () => {
    // US DST started 2026-03-08 (a 23-hour day).
    const now = Date.parse('2026-03-10T12:00:00Z')
    expect(lastDays(5, now, 'America/New_York')).toEqual(['2026-03-06', '2026-03-07', '2026-03-08', '2026-03-09', '2026-03-10'])
  })
})

describe('nextDueAfter (overdue recurring tasks do not come back once per missed day)', () => {
  it('skips every occurrence up to and including today', async () => {
    const { nextDueAfter } = await import('./time')
    expect(nextDueAfter('2026-12-05', 'daily', '2026-12-10')).toBe('2026-12-11')
    expect(nextDueAfter('2026-12-10', 'daily', '2026-12-10')).toBe('2026-12-11') // due today: tomorrow
    expect(nextDueAfter('2026-12-12', 'daily', '2026-12-10')).toBe('2026-12-13') // not yet due: the normal next day
    expect(nextDueAfter('2026-11-01', 'weekly', '2026-12-10')).toBe('2026-12-13')
    expect(nextDueAfter('2026-08-31', 'monthly', '2026-12-10')).toBe('2026-12-30')
  })
})
