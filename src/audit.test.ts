// Bugs found in the module audit: each test failed before its fix.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useStore } from './store'

const T0 = Date.parse('2026-05-01T10:00:00Z'), MIN = 60_000
const s = () => useStore.getState()
beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(T0); s().resetData()
  useStore.setState({ mode: 'focus', status: 'idle', endsAt: null, startedAt: null, focusCount: 0, activeTaskId: null, remainingMs: 25 * MIN })
})
afterEach(() => vi.useRealTimers())

describe('audit: timer', () => {
  it('changing Focus length mid-session does not change how much focus is recorded', () => {
    s().start(); vi.advanceTimersByTime(5 * MIN)
    s().updateSettings({ focusMin: 90 })
    vi.advanceTimersByTime(20 * MIN); s().complete()
    expect(s().sessions[0].durationMs).toBe(25 * MIN)
  })
})

describe('audit: sync', () => {
  it('a full resync also drops purchases the server no longer has', () => {
    useStore.setState({ unlocks: [{ id: 'weapon-iron', cost: 150, updatedAt: 1 }, { id: 'shield-iron', cost: 150, updatedAt: 1 }], dirty: {} })
    s().beginResync()
    s().applyRemote([{ kind: 'unlock', id: 'shield-iron', data: { cost: 150 }, updatedAt: 1, deleted: false }], 5)
    s().finishResync()
    expect(s().unlocks.map((u) => u.id)).toEqual(['shield-iron'])
  })
})

describe('audit: overlapping sessions', () => {
  it('logging the same hour twice is refused', () => {
    const at = T0 - 3 * 60 * MIN
    expect(s().logSession({ taskId: null, startedAt: at, minutes: 60 })).toBeNull()
    expect(s().logSession({ taskId: null, startedAt: at + 30 * MIN, minutes: 60 })).toMatch(/overlaps a session/)
    expect(s().logSession({ taskId: null, startedAt: at + 60 * MIN, minutes: 30 })).toBeNull() // right after: fine
    expect(s().sessions.filter((x) => !x.deleted)).toHaveLength(2)
  })
  it('editing a session onto another one is refused; editing it in place is fine', () => {
    const at = T0 - 5 * 60 * MIN
    s().logSession({ taskId: null, startedAt: at, minutes: 30 }); s().logSession({ taskId: null, startedAt: at + 60 * MIN, minutes: 30 })
    const [a, b] = s().sessions
    expect(s().editSession(b.id, { startedAt: at + 10 * MIN })).toMatch(/overlaps/)
    expect(s().editSession(a.id, { minutes: 45 })).toBeNull()
  })
})
