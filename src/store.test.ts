import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { migrate, useStore } from './store'

const T0 = Date.parse('2026-05-01T10:00:00Z')
const MIN = 60_000

const fresh = () => {
  useStore.getState().resetData()
  useStore.setState({
    mode: 'focus', status: 'idle', endsAt: null, startedAt: null, focusCount: 0, activeTaskId: null,
    remainingMs: useStore.getState().settings.focusMin * MIN,
  })
}
const s = () => useStore.getState()
const addTask = (title = 't') => {
  s().addTask({ title, projectId: 'inbox', estimate: 1 })
  return s().tasks.at(-1)!
}

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(T0); fresh() })
afterEach(() => vi.useRealTimers())

describe('timer', () => {
  it('records a completed session for the active task and moves to a short break', () => {
    const t = addTask(); s().setActiveTask(t.id)
    s().start(); vi.advanceTimersByTime(25 * MIN); s().complete()
    expect(s().sessions).toHaveLength(1)
    expect(s().sessions[0]).toMatchObject({ taskId: t.id, status: 'completed', durationMs: 25 * MIN })
    expect(s().mode).toBe('short')
    expect(s().dirty[`session:${s().sessions[0].id}`]).toBe(true)
  })

  it('takes a long break after every 4th focus block', () => {
    const modes: string[] = []
    for (let i = 0; i < 4; i++) {
      s().start(); vi.advanceTimersByTime(25 * MIN); s().complete(); modes.push(s().mode)
      s().skip() // break -> focus
    }
    expect(modes).toEqual(['short', 'short', 'short', 'long'])
  })

  it('does not give a long break when the very first focus block is skipped', () => {
    s().skip()
    expect(s().mode).toBe('short') // regression: 0 % 4 === 0 used to yield 'long'
    expect(s().sessions).toHaveLength(0)
  })

  it('pause keeps the remaining time and resume continues from it', () => {
    s().start(); vi.advanceTimersByTime(10 * MIN); s().pause()
    expect(s().remainingMs).toBe(15 * MIN)
    vi.advanceTimersByTime(60 * MIN) // paused: time must not move
    s().start()
    expect(s().endsAt).toBe(Date.now() + 15 * MIN)
  })

  it('records an abandoned session when a started focus block is reset', () => {
    s().start(); vi.advanceTimersByTime(10 * MIN); s().reset()
    expect(s().sessions).toHaveLength(1)
    expect(s().sessions[0]).toMatchObject({ status: 'abandoned', durationMs: 10 * MIN })
    expect(s().status).toBe('idle')
  })

  it('ignores blocks abandoned within the first minute (misclicks)', () => {
    s().start(); vi.advanceTimersByTime(20_000); s().reset()
    expect(s().sessions).toHaveLength(0)
  })

  it('stamps and clears completedAt when a task is toggled', () => {
    const t = addTask()
    s().toggleTask(t.id)
    expect(s().tasks[0]).toMatchObject({ completed: true, completedAt: T0 })
    s().toggleTask(t.id)
    expect(s().tasks[0]).toMatchObject({ completed: false, completedAt: null })
  })
})

describe('sync merge', () => {
  const remote = (id: string, updatedAt: number, title: string, deleted = false) =>
    ({ kind: 'task' as const, id, data: { title, projectId: 'inbox', estimate: 1, completed: false, completedAt: null, createdAt: 1, priority: 0, dueDate: null }, updatedAt, deleted })

  it('inserts unknown remote records and advances the cursor', () => {
    s().applyRemote([remote('r1', 5, 'from server')], 7)
    expect(s().tasks.map((t) => t.title)).toEqual(['from server'])
    expect(s().cursor).toBe(7)
  })

  it('keeps a dirty local edit that is newer than the server copy', () => {
    const t = addTask('local')
    s().applyRemote([remote(t.id, t.updatedAt - 1, 'older remote')], 1)
    expect(s().tasks[0].title).toBe('local')
  })

  it('takes a newer remote edit over a dirty local one', () => {
    const t = addTask('local')
    s().applyRemote([remote(t.id, t.updatedAt + 10, 'newer remote')], 1)
    expect(s().tasks[0].title).toBe('newer remote')
  })

  it('adopts the server copy (e.g. clamped timestamp) once the record is clean', () => {
    const t = addTask('local')
    s().markSynced([{ key: `task:${t.id}`, updatedAt: t.updatedAt }])
    expect(s().dirty[`task:${t.id}`]).toBeUndefined()
    s().applyRemote([remote(t.id, t.updatedAt - 1000, 'canonical')], 1) // server clamped it lower
    expect(s().tasks[0]).toMatchObject({ title: 'canonical', updatedAt: t.updatedAt - 1000 })
  })

  it('does not clear dirty if the record was edited while the request was in flight', () => {
    const t = addTask()
    const sent = { key: `task:${t.id}`, updatedAt: t.updatedAt }
    s().toggleTask(t.id) // edited after the snapshot was taken
    s().markSynced([sent])
    expect(s().dirty[sent.key]).toBe(true)
  })

  it('applies a remote tombstone', () => {
    const t = addTask()
    s().markSynced([{ key: `task:${t.id}`, updatedAt: t.updatedAt }])
    s().applyRemote([remote(t.id, t.updatedAt + 5, 'x', true)], 2)
    expect(s().tasks[0].deleted).toBe(true)
  })

  it('ignores record kinds it does not know', () => {
    expect(() => s().applyRemote([{ kind: 'future' as never, id: 'x', data: {}, updatedAt: 1, deleted: false }], 3)).not.toThrow()
  })
})

describe('migration', () => {
  it('upgrades v1 data: drops done counter, adds analytics fields', () => {
    const v1 = {
      tasks: [{ id: 'a', title: 'x', projectId: null, estimate: 2, done: 3, completed: true, createdAt: 50 }],
      sessions: [{ id: 's', taskId: 'a', startedAt: 100, durationMs: 1500000 }],
      projects: [{ id: 'inbox', name: 'Inbox' }],
      settings: { focusMin: 25 },
    }
    const out = migrate(v1, 1) as any
    expect(out.tasks[0]).toMatchObject({ id: 'a', priority: 0, dueDate: null, completedAt: 50 })
    expect(out.tasks[0].done).toBeUndefined()
    expect(out.sessions[0]).toMatchObject({ status: 'completed', updatedAt: 100 })
    expect(out.goals).toEqual([])
    expect(out.settings.timeZone).toBeTruthy()
  })
})
