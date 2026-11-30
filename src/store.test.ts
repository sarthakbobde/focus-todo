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

// ---------------- Phase 4 ----------------
import { serialize } from './store'
import { addDays, nextDue } from './time'
import { inSmartList } from './smartLists'
import { makeNoise } from './sound'
import type { Task } from './types'

describe('stopwatch', () => {
  it('banks elapsed time across pause/resume and logs a session on finish', () => {
    s().setMode('stopwatch')
    s().start(); const startedAt = s().startedAt!
    vi.advanceTimersByTime(30 * MIN); s().pause()
    expect(s().remainingMs).toBe(30 * MIN) // banked elapsed
    vi.advanceTimersByTime(10 * MIN) // paused: must not count
    s().start(); vi.advanceTimersByTime(5 * MIN)
    s().complete()
    expect(s().sessions).toHaveLength(1)
    expect(s().sessions[0]).toMatchObject({ id: `focus-${startedAt}`, durationMs: 35 * MIN, status: 'completed' })
    expect(s()).toMatchObject({ mode: 'stopwatch', status: 'idle', remainingMs: 0 }) // no break follows a stopwatch
  })

  it('discards runs shorter than a minute and cannot switch mode mid-run', () => {
    s().setMode('stopwatch'); s().start(); vi.advanceTimersByTime(20_000)
    s().setMode('focus')
    expect(s().mode).toBe('stopwatch')
    s().complete()
    expect(s().sessions).toHaveLength(0)
  })
})

describe('timer shared between devices', () => {
  it('device B adopts a timer started on device A and completes into the SAME session', () => {
    s().start()
    const timer = serialize(s(), 'timer:current')!
    expect(timer.data).toMatchObject({ mode: 'focus', status: 'running' })
    const startedAt = s().startedAt!

    // --- device B: a fresh install that has just pulled A's timer ---
    fresh(); expect(s().status).toBe('idle')
    s().applyRemote([timer], 1)
    expect(s()).toMatchObject({ status: 'running', startedAt, endsAt: timer.data.endsAt })

    // The timer runs out on B first, and later A's copy of the same session arrives.
    vi.advanceTimersByTime(25 * MIN); s().complete()
    const mine = s().sessions[0]
    s().applyRemote([{ kind: 'session', id: `focus-${startedAt}`, data: { ...mine }, updatedAt: mine.updatedAt, deleted: false }], 2)
    expect(s().sessions).toHaveLength(1) // not two
    expect(mine.id).toBe(`focus-${startedAt}`)
  })

  it('does not let an older remote timer overwrite a newer local one', () => {
    s().start()
    const stale = { ...serialize(s(), 'timer:current')!, updatedAt: 1, data: { ...serialize(s(), 'timer:current')!.data, status: 'idle' } }
    s().applyRemote([stale], 1)
    expect(s().status).toBe('running')
  })

  it('refreshes an idle countdown when synced timer lengths arrive', () => {
    expect(s().remainingMs).toBe(25 * MIN)
    s().applyRemote([{ kind: 'prefs', id: 'main', data: { focusMin: 50 }, updatedAt: Date.now() + 1000, deleted: false }], 1)
    expect(s().settings.focusMin).toBe(50)
    expect(s().remainingMs).toBe(50 * MIN) // regression: used to stay at 25:00
    s().updateSettings({ focusMin: 25 }) // restore for other tests
  })

  it('syncs timer lengths but never the time zone', () => {
    s().updateSettings({ focusMin: 30 })
    expect(s().dirty['prefs:main']).toBe(true)
    const prefs = serialize(s(), 'prefs:main')!
    expect(prefs.data).toMatchObject({ focusMin: 30 })
    expect(prefs.data).not.toHaveProperty('timeZone')

    useStore.setState({ dirty: {} })
    s().updateSettings({ timeZone: 'Asia/Tokyo' })
    expect(s().dirty['prefs:main']).toBeUndefined()
  })
})

describe('recurring tasks', () => {
  const addRecurring = (repeat: 'daily' | 'weekly' | 'monthly', dueDate: string) => {
    s().addTask({ title: 'water plants', projectId: 'inbox', estimate: 1, dueDate, repeat })
    return s().tasks.at(-1)!
  }

  it('completing creates the next occurrence with a deterministic id', () => {
    const t = addRecurring('weekly', '2026-05-04')
    s().toggleTask(t.id)
    const next = s().tasks.find((x) => x.id === `${t.id}:next:2026-05-11`)!
    expect(next).toMatchObject({ dueDate: '2026-05-11', completed: false, repeat: 'weekly', title: 'water plants' })
    expect(s().dirty[`task:${next.id}`]).toBe(true)
  })

  it('un-completing and re-completing does not duplicate the next occurrence', () => {
    const t = addRecurring('daily', '2026-05-04')
    s().toggleTask(t.id); s().toggleTask(t.id); s().toggleTask(t.id)
    expect(s().tasks.filter((x) => x.dueDate === '2026-05-05')).toHaveLength(1)
  })

  it('chains from the next occurrence, keeping the ids tidy', () => {
    const t = addRecurring('daily', '2026-05-04')
    s().toggleTask(t.id)
    const n1 = s().tasks.at(-1)!
    s().toggleTask(n1.id)
    expect(s().tasks.at(-1)!.id).toBe(`${t.id}:next:2026-05-06`) // not :next:..:next:..
  })

  it('syncs tasks whose ids contain colons', () => {
    const t = addRecurring('daily', '2026-05-04'); s().toggleTask(t.id)
    const n1 = s().tasks.at(-1)!
    expect(serialize(s(), `task:${n1.id}`)).toMatchObject({ kind: 'task', id: n1.id })
  })

  it('nextDue clamps month ends and rolls the year', () => {
    expect(nextDue('2026-01-31', 'monthly')).toBe('2026-02-28')
    expect(nextDue('2028-01-31', 'monthly')).toBe('2028-02-29') // leap year
    expect(nextDue('2026-12-15', 'monthly')).toBe('2027-01-15')
    expect(nextDue('2026-12-31', 'daily')).toBe('2027-01-01')
  })
})

describe('smart lists', () => {
  const today = '2026-05-13'
  const t = (o: Partial<Task>): Task => ({ id: 'x', title: 'x', projectId: null, estimate: 1, priority: 0, dueDate: null, completed: false, completedAt: null, createdAt: 0, updatedAt: 0, ...o })
  it('classifies by due date', () => {
    expect(inSmartList(t({ dueDate: today }), 'today', today)).toBe(true)
    expect(inSmartList(t({ dueDate: addDays(today, 1) }), 'tomorrow', today)).toBe(true)
    expect(inSmartList(t({ dueDate: '2026-05-12' }), 'overdue', today)).toBe(true)
    expect(inSmartList(t({ dueDate: '2026-05-20' }), 'upcoming', today)).toBe(true)
    expect(inSmartList(t({}), 'nodate', today)).toBe(true)
  })
  it('hides finished and deleted tasks from every list but All (deleted from all)', () => {
    expect(inSmartList(t({ dueDate: '2026-05-01', completed: true }), 'overdue', today)).toBe(false)
    expect(inSmartList(t({ completed: true }), 'all', today)).toBe(true)
    expect(inSmartList(t({ deleted: true }), 'all', today)).toBe(false)
  })
})

describe('noise', () => {
  it('stays within [-1, 1] and is not constant', () => {
    for (const kind of ['white', 'brown'] as const) {
      const n = makeNoise(kind, 5000)
      expect(Math.max(...n)).toBeLessThanOrEqual(1)
      expect(Math.min(...n)).toBeGreaterThanOrEqual(-1)
      expect(new Set(n).size).toBeGreaterThan(100)
    }
  })
})
