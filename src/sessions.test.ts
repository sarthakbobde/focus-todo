import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { gameFor } from './game/useGame'
import { MAX_MANUAL_MIN, checkSession } from './sessions'
import { useStore } from './store'
import { fromLocalInput, toLocalInput } from './time'

const NOW = Date.parse('2026-05-01T10:00:00Z'), MIN = 60_000
const s = () => useStore.getState()
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(NOW); s().resetData() })
afterEach(() => vi.useRealTimers())

describe('checkSession', () => {
  it('accepts a sane past session', () => expect(checkSession(NOW - 60 * MIN, 25, NOW)).toBeNull())
  it('refuses the future, nonsense lengths and bad dates', () => {
    expect(checkSession(NOW + 5 * MIN, 25, NOW)).toMatch(/future/)
    expect(checkSession(NOW - 10 * MIN, 25, NOW)).toMatch(/future/) // it would end 15 minutes from now
    expect(checkSession(NOW - 60 * MIN, 0, NOW)).toMatch(/at least/)
    expect(checkSession(NOW - 60 * MIN, 1.5, NOW)).toMatch(/whole/)
    expect(checkSession(NOW - 60 * MIN, Number.NaN, NOW)).toMatch(/whole/)
    expect(checkSession(NOW - 24 * 60 * MIN, MAX_MANUAL_MIN + 1, NOW)).toMatch(/at most/)
    expect(checkSession(null, 25, NOW)).toMatch(/valid/)
  })
})

describe('logging, editing and removing sessions', () => {
  it('logs a manual session with its own id and marks it for sync', () => {
    expect(s().logSession({ taskId: null, startedAt: NOW - 2 * 60 * MIN, minutes: 40 })).toBeNull()
    const x = s().sessions[0]
    expect(x).toMatchObject({ taskId: null, durationMs: 40 * MIN, status: 'completed' }); expect(x.id).toMatch(/^manual-/)
    expect(s().dirty[`session:${x.id}`]).toBe(true)
    expect(s().logSession({ taskId: null, startedAt: NOW - 4 * 60 * MIN, minutes: 40 })).toBeNull(); expect(s().sessions[0].id).not.toBe(s().sessions[1].id) // two logs are two sessions (at different times: the same time twice is refused)
  })
  it('rejects invalid input without touching anything', () => {
    expect(s().logSession({ taskId: null, startedAt: NOW + MIN, minutes: 25 })).toMatch(/future/); expect(s().sessions).toHaveLength(0)
  })
  it('edits minutes, task and start, bumping updatedAt, and refuses a bad edit', () => {
    s().logSession({ taskId: null, startedAt: NOW - 3 * 60 * MIN, minutes: 25 }); const id = s().sessions[0].id
    vi.setSystemTime(NOW + 5 * MIN)
    expect(s().editSession(id, { minutes: 50, taskId: 't1', startedAt: NOW - 4 * 60 * MIN })).toBeNull()
    expect(s().sessions[0]).toMatchObject({ durationMs: 50 * MIN, taskId: 't1', startedAt: NOW - 4 * 60 * MIN }); expect(s().sessions[0].updatedAt).toBeGreaterThan(NOW)
    expect(s().editSession(id, { minutes: 5000 })).toMatch(/at most/); expect(s().sessions[0].durationMs).toBe(50 * MIN)
    expect(s().editSession('nope', { minutes: 5 })).toMatch(/no longer/)
  })
  it('removes with a tombstone (so other devices delete it too) and cannot be edited afterwards', () => {
    s().logSession({ taskId: null, startedAt: NOW - 3 * 60 * MIN, minutes: 25 }); const id = s().sessions[0].id
    s().removeSession(id); expect(s().sessions[0].deleted).toBe(true); expect(s().dirty[`session:${id}`]).toBe(true)
    expect(s().editSession(id, { minutes: 10 })).toMatch(/no longer/)
  })
  it('XP, streak, battle damage and drops all follow the edit', () => {
    const xp = () => gameFor(s(), NOW).xp.total, dmg = () => gameFor(s(), NOW).battle.today.damage
    expect(xp()).toBe(0)
    s().logSession({ taskId: null, startedAt: NOW - 2 * 60 * MIN, minutes: 25 }); const id = s().sessions[0].id
    expect(xp()).toBeGreaterThan(0); expect(gameFor(s(), NOW).streak.current).toBe(1); const d1 = dmg()
    s().editSession(id, { minutes: 50 }); expect(dmg()).toBeGreaterThan(d1)
    s().removeSession(id); expect(xp()).toBe(0); expect(dmg()).toBe(0); expect(gameFor(s(), NOW).streak.current).toBe(0)
  })
})

describe('datetime-local in a time zone', () => {
  it('round-trips in several zones, including across a DST change', () => {
    for (const tz of ['UTC', 'America/New_York', 'Asia/Kolkata', 'Pacific/Auckland']) for (const ts of [NOW, Date.parse('2026-03-08T07:30:00Z'), Date.parse('2026-11-01T09:15:00Z'), Date.parse('2026-10-25T00:45:00Z')]) {
      const text = toLocalInput(ts, tz); expect(fromLocalInput(text, tz), `${tz} ${text}`).toBe(Math.floor(ts / MIN) * MIN)
    }
  })
  it('reads the wall clock of the chosen zone, not the browser', () => {
    expect(toLocalInput(Date.parse('2026-05-01T10:00:00Z'), 'Asia/Kolkata')).toBe('2026-05-01T15:30')
    expect(fromLocalInput('2026-05-01T15:30', 'Asia/Kolkata')).toBe(Date.parse('2026-05-01T10:00:00Z'))
    expect(fromLocalInput('garbage', 'UTC')).toBeNull(); expect(fromLocalInput('', 'UTC')).toBeNull()
  })
})
