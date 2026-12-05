import { describe, expect, it } from 'vitest'
import { OVERTIME_WINDOW_MS, overtimeCandidate } from './overtime'
import type { Session } from './types'

const MIN = 60_000
const ses = (id: string, startedAt: number, min = 25, o: Partial<Session> = {}): Session => ({ id, taskId: null, startedAt, durationMs: min * MIN, status: 'completed', updatedAt: 0, ...o })
const T0 = 1_000_000 * MIN

describe('overtimeCandidate', () => {
  const s = [ses(`focus-${T0}`, T0)]
  const end = T0 + 25 * MIN
  it('offers the session that just ended while a break is waiting', () => expect(overtimeCandidate(s, 'short', 'idle', end + 3 * MIN)?.id).toBe(`focus-${T0}`))
  it('works for a long break too', () => expect(overtimeCandidate(s, 'long', 'idle', end + MIN)).not.toBeNull())
  it('expires after the window', () => {
    expect(overtimeCandidate(s, 'short', 'idle', end + OVERTIME_WINDOW_MS)).not.toBeNull()
    expect(overtimeCandidate(s, 'short', 'idle', end + OVERTIME_WINDOW_MS + 1)).toBeNull()
  })
  it('needs the idle break state (not while anything is running, paused or in focus mode)', () => {
    expect(overtimeCandidate(s, 'short', 'running', end + MIN)).toBeNull()
    expect(overtimeCandidate(s, 'short', 'paused', end + MIN)).toBeNull()
    expect(overtimeCandidate(s, 'focus', 'idle', end + MIN)).toBeNull()
    expect(overtimeCandidate(s, 'stopwatch', 'idle', end + MIN)).toBeNull()
  })
  it('only extends timer-made, completed, live sessions', () => {
    expect(overtimeCandidate([ses('manual-1', T0)], 'short', 'idle', end + MIN)).toBeNull()
    expect(overtimeCandidate([ses(`focus-${T0}-x`, T0)], 'short', 'idle', end + MIN)).toBeNull()
    expect(overtimeCandidate([ses(`focus-${T0}`, T0, 25, { status: 'abandoned' })], 'short', 'idle', end + MIN)).toBeNull()
    expect(overtimeCandidate([ses(`focus-${T0}`, T0, 25, { deleted: true })], 'short', 'idle', end + MIN)).toBeNull()
  })
  it('picks the latest-ending one and never a time in the future', () => {
    const two = [ses(`focus-${T0}`, T0), ses(`focus-${T0 + 40 * MIN}`, T0 + 40 * MIN)]
    expect(overtimeCandidate(two, 'short', 'idle', T0 + 70 * MIN)?.id).toBe(`focus-${T0 + 40 * MIN}`)
    expect(overtimeCandidate(s, 'short', 'idle', end - MIN)).toBeNull()
  })
})
