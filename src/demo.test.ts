import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAuth } from './auth'
import { DEMO_DAYS, makeDemo } from './demo'
import { gameFor } from './game/useGame'
import { serialize, useStore } from './store'
import { syncNow } from './sync'
import { addDays, dayKey } from './time'

const NOW = Date.parse('2026-05-20T15:00:00Z'), TZ = 'Asia/Kolkata'
const s = () => useStore.getState()

describe('makeDemo', () => {
  const d = makeDemo(NOW, TZ)
  it('is repeatable for the same inputs and differs with another seed', () => {
    expect(makeDemo(NOW, TZ)).toEqual(d); expect(makeDemo(NOW, TZ, 99).sessions.length).not.toBe(0); expect(makeDemo(NOW, TZ, 99)).not.toEqual(d)
  })
  it('fills about 60 days with believable sessions, none today or in the future', () => {
    const days = new Set(d.sessions.map((x) => dayKey(x.startedAt, TZ))), today = dayKey(NOW, TZ)
    expect(days.size).toBeGreaterThan(35); expect(days.size).toBeLessThanOrEqual(DEMO_DAYS)
    expect(d.sessions.length).toBeGreaterThan(100); expect(d.sessions.every((x) => x.startedAt + x.durationMs <= NOW && dayKey(x.startedAt, TZ) < today)).toBe(true)
    expect(Math.min(...[...days].map((k) => (Date.parse(today) - Date.parse(k)) / 86_400_000))).toBeGreaterThanOrEqual(1); expect(days.has(addDays(today, -DEMO_DAYS - 1))).toBe(false)
    expect(d.sessions.some((x) => x.status === 'abandoned')).toBe(true); expect(d.sessions.some((x) => x.durationMs >= 45 * 60_000)).toBe(true)
  })
  it('flags everything demo, with unique ids and tasks that point at demo projects', () => {
    const all = [...d.projects, ...d.tasks, ...d.sessions]; expect(all.every((x) => x.demo)).toBe(true)
    expect(new Set(all.map((x) => x.id)).size).toBe(all.length); expect(d.tasks.every((t) => d.projects.some((p) => p.id === t.projectId))).toBe(true)
    expect(d.sessions.every((x) => !x.taskId || d.tasks.some((t) => t.id === x.taskId))).toBe(true)
    expect(d.tasks.some((t) => t.completed)).toBe(true); expect(d.tasks.some((t) => t.subtasks?.length)).toBe(true)
  })
})

describe('loading, clearing and syncing', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(NOW); s().resetData(); s().updateSettings({ timeZone: TZ }) })
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

  it('loads once, gives the game real history, and clears in one go without touching your own data', () => {
    s().addTask({ title: 'my own task', projectId: 'inbox', estimate: 1 }); s().logSession({ taskId: null, startedAt: NOW - 3 * 3_600_000, minutes: 25 })
    expect(s().loadDemo()).toBe(true); expect(s().loadDemo()).toBe(false) // not twice
    const g = gameFor(s(), NOW); expect(g.xp.total).toBeGreaterThan(1000); expect(g.streak.longest).toBeGreaterThan(2); expect(g.stable.drops.length).toBeGreaterThan(20)
    s().clearDemo()
    expect(s().sessions).toHaveLength(1); expect(s().tasks.map((t) => t.title)).toEqual(['my own task']); expect(s().projects.map((p) => p.id)).toEqual(['inbox'])
    expect(s().loadDemo()).toBe(true) // can be loaded again after removing
  })
  it('clearing an active demo task releases the timer', () => {
    s().loadDemo(); s().setActiveTask(s().tasks[0].id); s().clearDemo(); expect(s().activeTaskId).toBeNull()
  })
  it('is never serialized, even after markAllDirty', () => {
    s().loadDemo(); s().addTask({ title: 'real', projectId: 'inbox', estimate: 1 }); s().markAllDirty()
    const sent = Object.keys(s().dirty).map((k) => serialize(s(), k)).filter(Boolean)
    expect(sent.map((c) => c!.kind + ':' + (c!.data as { title?: string }).title)).toEqual(['task:real'])
  })
  it('never goes to the server, and its dirty marks are dropped after a sync', async () => {
    useAuth.setState({ token: 't', email: 'a@x.com', signedIn: true, status: 'idle', lastSyncedAt: null })
    s().loadDemo(); s().addTask({ title: 'real', projectId: 'inbox', estimate: 1 }); s().markAllDirty()
    const bodies: { changes: { id: string }[] }[] = []
    vi.stubGlobal('fetch', vi.fn(async (_u: string, init: RequestInit) => { bodies.push(JSON.parse(String(init.body))); return { ok: true, status: 200, json: async () => ({ cursor: 1, hasMore: false, changes: [] }) } as Response }))
    await syncNow()
    expect(bodies.flatMap((b) => b.changes).map((c) => c.id).some((id) => id.startsWith('demo'))).toBe(false); expect(bodies[0].changes).toHaveLength(1)
    expect(Object.keys(s().dirty)).toHaveLength(0)
  })
})
