import { describe, expect, it } from 'vitest'
import { DEFAULT_NUDGE, nudgeDue, sanitize, type NudgeInput } from './nudge'

const MIN = 60_000
const base: NudgeInput = { now: 100 * MIN, minuteOfDay: 10 * 60, cfg: { ...DEFAULT_NUDGE, on: true, idleMin: 20 }, status: 'idle', lastActivity: 0, openedAt: 0, dismissedAt: null }

describe('nudgeDue', () => {
  it('is off by default', () => expect(nudgeDue({ ...base, cfg: DEFAULT_NUDGE })).toBe(false))
  it('fires after a full idle period in your hours', () => expect(nudgeDue(base)).toBe(true))
  it('waits for the idle period since the last session ended', () => {
    expect(nudgeDue({ ...base, lastActivity: 90 * MIN })).toBe(false)
    expect(nudgeDue({ ...base, lastActivity: 80 * MIN })).toBe(true)
  })
  it('does not nag the moment you open the app', () => expect(nudgeDue({ ...base, openedAt: 95 * MIN, lastActivity: null })).toBe(false))
  it('stays quiet while a timer is running or paused', () => { expect(nudgeDue({ ...base, status: 'running' })).toBe(false); expect(nudgeDue({ ...base, status: 'paused' })).toBe(false) })
  it('respects your hours (end is exclusive)', () => {
    expect([8 * 60 + 59, 9 * 60, 17 * 60 + 59, 18 * 60].map((m) => nudgeDue({ ...base, minuteOfDay: m }))).toEqual([false, true, true, false])
  })
  it('"Not now" silences it for one idle period', () => {
    expect(nudgeDue({ ...base, dismissedAt: 95 * MIN })).toBe(false)
    expect(nudgeDue({ ...base, dismissedAt: 70 * MIN })).toBe(true)
  })
})

describe('sanitize', () => {
  it('clamps and repairs bad values', () => {
    expect(sanitize({ on: true, idleMin: 1, fromHour: 30, toHour: 3 })).toEqual({ on: true, idleMin: 5, fromHour: 23, toHour: 24 })
    expect(sanitize({ idleMin: NaN as unknown as number })).toEqual(DEFAULT_NUDGE)
    expect(sanitize({ on: 'yes' as unknown as boolean }).on).toBe(false)
  })
})
