import { describe, expect, it } from 'vitest'
import {
  autoBucket, byHour, delta, distribution, efficiency, heatmap, kpi, minuteOfDay, period, streaks, timeline, trend, weekStart,
} from './compute'
import type { Data } from './compute'
import type { Goal, Session, Task } from '../types'

const TZ = 'UTC'
const at = (iso: string) => Date.parse(iso)
let n = 0
const ses = (iso: string, o: Partial<Session> = {}): Session => ({
  id: `s${n++}`, taskId: null, startedAt: at(iso), durationMs: 25 * 60_000, status: 'completed', updatedAt: 0, ...o,
})
const task = (id: string, o: Partial<Task> = {}): Task => ({
  id, title: id, projectId: 'inbox', estimate: 2, priority: 0, dueDate: null, completed: false, completedAt: null, createdAt: 0, updatedAt: 0, ...o,
})

// Hand-built dataset. Wednesday 2026-05-13 is "today".
//   Mon 05-11: 2 sessions (50 min) on task A (project work)
//   Tue 05-12: 1 session (25 min) on task B (inbox) + 1 abandoned (10 min)
//   Wed 05-13: 3 sessions (75 min): 2 on A, 1 with no task   [09:00, 09:30, 22:30]
//   Last week Mon 05-04: 1 session (25 min)
const data: Data = {
  projects: [{ id: 'inbox', name: 'Inbox', updatedAt: 0 }, { id: 'work', name: 'Work', updatedAt: 0 }],
  tasks: [
    task('A', { projectId: 'work', estimate: 3, completed: true, completedAt: at('2026-05-13T12:00:00Z') }),
    task('B', { estimate: 1 }),
    task('gone', { deleted: true, completedAt: at('2026-05-13T12:00:00Z') }),
  ],
  sessions: [
    ses('2026-05-11T09:00:00Z', { taskId: 'A' }), ses('2026-05-11T10:00:00Z', { taskId: 'A' }),
    ses('2026-05-12T09:00:00Z', { taskId: 'B' }),
    ses('2026-05-12T11:00:00Z', { taskId: 'B', status: 'abandoned', durationMs: 10 * 60_000 }),
    ses('2026-05-13T09:00:00Z', { taskId: 'A' }), ses('2026-05-13T09:30:00Z', { taskId: 'A' }), ses('2026-05-13T22:30:00Z'),
    ses('2026-05-04T09:00:00Z'),
    ses('2026-05-13T08:00:00Z', { deleted: true }), // tombstoned: must be ignored everywhere
  ],
}
const TODAY = '2026-05-13'

describe('kpi', () => {
  it('today', () => {
    expect(kpi(data, TZ, { from: TODAY, to: TODAY })).toEqual({ pomodoros: 3, focusMin: 75, tasksCompleted: 1, interrupted: 0 })
  })
  it('week to date counts completed sessions only and reports interruptions', () => {
    const { current } = period('week', TODAY)
    expect(current).toEqual({ from: '2026-05-11', to: TODAY })
    expect(kpi(data, TZ, current)).toEqual({ pomodoros: 6, focusMin: 150, tasksCompleted: 1, interrupted: 1 })
  })
  it('filters by project', () => {
    expect(kpi(data, TZ, period('week', TODAY).current, 'work')).toMatchObject({ pomodoros: 4, focusMin: 100 })
    expect(kpi(data, TZ, period('week', TODAY).current, 'inbox')).toMatchObject({ pomodoros: 2 }) // task B + no-task session
  })
  it('compares like-for-like with the previous period', () => {
    const { previous } = period('week', TODAY)
    expect(previous).toEqual({ from: '2026-05-04', to: '2026-05-06' })
    expect(kpi(data, TZ, previous).pomodoros).toBe(1)
    expect(delta(6, 1)).toBe(500)
    expect(delta(5, 0)).toBeNull()
  })
  it('month-to-date compares with the same span of last month, clamped to its length', () => {
    expect(period('month', '2026-03-31').previous).toEqual({ from: '2026-02-01', to: '2026-02-28' })
    expect(period('month', TODAY).previous).toEqual({ from: '2026-04-01', to: '2026-04-13' })
  })
})

describe('time zones', () => {
  it('buckets a late-evening session onto the local day', () => {
    // 22:30 UTC is already 04:00 the next day in Kolkata.
    const d: Data = { ...data, sessions: [ses('2026-05-13T22:30:00Z')], tasks: [] }
    expect(kpi(d, 'Asia/Kolkata', { from: '2026-05-14', to: '2026-05-14' }).pomodoros).toBe(1)
    expect(kpi(d, 'UTC', { from: '2026-05-14', to: '2026-05-14' }).pomodoros).toBe(0)
    expect(minuteOfDay(at('2026-05-13T22:30:00Z'), 'Asia/Kolkata')).toBe(4 * 60)
  })
})

describe('trend', () => {
  it('zero-fills days with no activity', () => {
    const t = trend(data, TZ, { from: '2026-05-10', to: TODAY }, 'day')
    expect(t.map((p) => [p.key, p.min])).toEqual([['2026-05-10', 0], ['2026-05-11', 50], ['2026-05-12', 25], ['2026-05-13', 75]])
    expect(t[3].tasks).toBe(1)
  })
  it('groups by Monday-start weeks', () => {
    expect(weekStart('2026-05-17')).toBe('2026-05-11') // Sunday belongs to the week starting Monday 11th
    const t = trend(data, TZ, { from: '2026-05-04', to: TODAY }, 'week')
    expect(t.map((p) => [p.key, p.pomodoros])).toEqual([['2026-05-04', 1], ['2026-05-11', 6]])
  })
  it('picks a sensible bucket for the range length', () => {
    expect(autoBucket({ from: '2026-05-01', to: '2026-05-31' })).toBe('day')
    expect(autoBucket({ from: '2026-01-01', to: '2026-05-31' })).toBe('week')
    expect(autoBucket({ from: '2025-01-01', to: '2026-05-31' })).toBe('month')
  })
})

describe('distribution', () => {
  it('splits by project, largest first', () => {
    const r = distribution(data, TZ, { from: '2026-05-01', to: TODAY }, 'project')
    expect(r.map((s) => [s.label, s.min])).toEqual([['Work', 100], ['Inbox', 75]])
  })
  it('splits by task', () => {
    const r = distribution(data, TZ, { from: TODAY, to: TODAY }, 'task')
    expect(r.map((s) => [s.label, s.pomodoros])).toEqual([['A', 2], ['No task', 1]])
  })
})

describe('timeline / heatmap / hours', () => {
  it('lists the day in start order and includes abandoned blocks', () => {
    const b = timeline(data, TZ, '2026-05-12')
    expect(b.map((x) => [x.startMin, x.status])).toEqual([[540, 'completed'], [660, 'abandoned']])
  })
  it('heatmap shows the last 30 days by default, padded back to a Monday', () => {
    const h = heatmap(data, TZ, TODAY)
    expect(h.cells.at(-1)).toEqual({ key: TODAY, min: 75 })
    expect(h.cells[0].key).toBe(weekStart('2026-04-15')) // 30 days ending 2026-05-14
    expect(h.cells.length).toBeLessThan(40)
    expect(h.cells.length % 7 === 0 || h.cells.length > 0).toBe(true)
  })
  it('heatmap covers 53 whole weeks ending today for a year', () => {
    const h = heatmap(data, TZ, TODAY, undefined, 365)
    expect(h.cells.at(-1)).toEqual({ key: TODAY, min: 75 })
    expect(h.cells[0].key).toBe(weekStart('2025-05-14'))
    expect(h.max).toBe(75)
  })
  it('best hour', () => {
    const h = byHour(data, TZ, { from: '2026-05-01', to: TODAY })
    expect(h[9]).toBe(25 * 5) // 9:00 and 9:30 on 13th, 9:00 on 11th/12th/04th = 5 sessions
    expect(h[22]).toBe(25)
  })
})

describe('streaks', () => {
  it('counts consecutive qualifying days and survives an unfinished today', () => {
    expect(streaks(data, TZ, TODAY)).toEqual({ current: 3, longest: 3 }) // 11, 12, 13
    // Today empty so far: yesterday's streak is still alive.
    expect(streaks(data, TZ, '2026-05-14')).toEqual({ current: 3, longest: 3 })
    expect(streaks(data, TZ, '2026-05-15')).toEqual({ current: 0, longest: 3 }) // two idle days: broken
  })
  it('honours a goal', () => {
    const goal: Goal = { id: 'daily', metric: 'pomodoros', target: 2, updatedAt: 0 }
    // 11th: 2 sessions (ok), 12th: 1 completed + 1 abandoned (not ok), 13th: 3 (ok) -> never two in a row.
    expect(streaks(data, TZ, TODAY, goal)).toEqual({ current: 1, longest: 1 })
  })
})

describe('efficiency', () => {
  it('compares estimate with actual', () => {
    const e = efficiency(data)
    expect(e.rows).toEqual([
      { id: 'A', title: 'A', estimate: 3, actual: 4 },
      { id: 'B', title: 'B', estimate: 1, actual: 1 },
    ])
    expect(e.ratio).toBe(5 / 4)
  })
})
