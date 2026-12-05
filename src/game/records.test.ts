import { describe, expect, it } from 'vitest'
import type { Data } from '../reports/compute'
import type { Goal, Session, Task } from '../types'
import { fmtMinutes, headlineFor, personalRecords, weeklyRecap } from './records'

const TZ = 'UTC', MIN = 60_000
const at = (iso: string) => Date.parse(iso)
let n = 0
const ses = (iso: string, o: Partial<Session> = {}): Session => ({ id: `r${n++}`, taskId: null, startedAt: at(iso), durationMs: 25 * MIN, status: 'completed', updatedAt: 0, ...o })
const task = (id: string, o: Partial<Task> = {}): Task => ({ id, title: id, projectId: 'work', estimate: 2, priority: 0, dueDate: null, completed: false, completedAt: null, createdAt: 0, updatedAt: 0, ...o })
const data = (sessions: Session[], tasks: Task[] = []): Data => ({
  sessions, tasks, projects: [{ id: 'inbox', name: 'Inbox', updatedAt: 0 }, { id: 'work', name: 'Work', updatedAt: 0 }],
})
const goal = (target: number): Goal => ({ id: 'daily', metric: 'pomodoros', target, updatedAt: 0 })

// 2026-05-11 is a Monday. Sessions are spaced 2h apart or more, so no combos muddy the XP arithmetic.
//   previous week  Mon 04: 2 sessions (50 min)
//   this week      Mon 11: 2 (50) | Tue 12: one 60-min session + one abandoned | Wed 13: 3 (75) | Thu 14: none | Fri 15: 1 (25)
const sessions = [
  ses('2026-05-04T09:00:00Z'), ses('2026-05-04T12:00:00Z'),
  ses('2026-05-11T09:00:00Z', { taskId: 'A' }), ses('2026-05-11T12:00:00Z', { taskId: 'A' }),
  ses('2026-05-12T09:00:00Z', { taskId: 'A', durationMs: 60 * MIN }), ses('2026-05-12T13:00:00Z', { status: 'abandoned', durationMs: 10 * MIN }),
  ses('2026-05-13T09:00:00Z', { taskId: 'B' }), ses('2026-05-13T11:00:00Z', { taskId: 'B' }), ses('2026-05-13T13:00:00Z'),
  ses('2026-05-15T09:00:00Z'),
  ses('2026-05-14T09:00:00Z', { deleted: true }), // tombstoned: must never count
]
const tasks = [task('A', { completed: true, completedAt: at('2026-05-12T12:00:00Z') }), task('B', { projectId: 'inbox' }), task('old', { completed: true, completedAt: at('2026-05-05T12:00:00Z') })]
const D = data(sessions, tasks)
const TODAY = '2026-05-15'

describe('personal records', () => {
  const r = personalRecords(D, TZ, undefined, TODAY)
  it('best day is the one with the most focus minutes', () => expect(r.bestDay).toEqual({ day: '2026-05-13', minutes: 75, sessions: 3 }))
  it('most sessions in a day', () => expect(r.mostSessions).toEqual({ day: '2026-05-13', sessions: 3 }))
  it('longest single session counts finished sessions only', () => expect(r.longestSession).toEqual({ day: '2026-05-12', minutes: 60 }))
  it('best week groups Monday to Sunday', () => expect(r.bestWeek).toEqual({ from: '2026-05-11', minutes: 210, sessions: 7 }))
  it('totals ignore abandoned and deleted sessions', () => {
    expect(r.totalSessions).toBe(9); expect(r.totalMinutes).toBe(9 * 25 + 35) // eight 25-min sessions + one 60-min
    expect(r.activeDays).toBe(5); expect(r.tasksDone).toBe(2)
  })
  it('on a tie the earlier date keeps the record', () => {
    const t = personalRecords(data([ses('2026-05-12T09:00:00Z'), ses('2026-05-11T09:00:00Z')]), TZ, undefined, TODAY)
    expect(t.bestDay!.day).toBe('2026-05-11')
  })
  it('is empty-safe', () => {
    expect(personalRecords(data([]), TZ, undefined, TODAY)).toMatchObject({ bestDay: null, mostSessions: null, longestSession: null, bestWeek: null, longestStreak: 0, bestCombo: 0, totalSessions: 0 })
  })
  it('reports the best combo', () => {
    const chain = [0, 1, 2].map((i) => ses(new Date(at('2026-05-11T09:00:00Z') + i * 30 * MIN).toISOString()))
    expect(personalRecords(data(chain), TZ, undefined, TODAY).bestCombo).toBe(3)
  })
})

describe('weekly recap', () => {
  const r = weeklyRecap(D, TZ, undefined, TODAY)
  it('covers Monday to Sunday with seven days, marking the days still to come', () => {
    expect([r.from, r.to]).toEqual(['2026-05-11', '2026-05-17'])
    expect(r.days.map((d) => d.day)).toEqual(['2026-05-11', '2026-05-12', '2026-05-13', '2026-05-14', '2026-05-15', '2026-05-16', '2026-05-17'])
    expect(r.days.map((d) => d.future)).toEqual([false, false, false, false, false, true, true])
    expect(r.days.map((d) => Math.round(d.minutes))).toEqual([50, 60, 75, 0, 25, 0, 0])
  })
  it('totals', () => {
    expect(r).toMatchObject({ minutes: 210, sessions: 7, interrupted: 1, tasksDone: 1 })
    expect(r.bestDay).toEqual({ day: '2026-05-13', minutes: 75 })
    expect(r.trees).toMatchObject({ grown: 7, withered: 1 })
    expect(r.trees.kinds.filter((k) => k === 'withered')).toHaveLength(1)
  })
  it('compares with the previous week', () => {
    expect(r.prevMinutes).toBe(50); expect(r.deltaPct).toBe(320)
    expect(r.headline).toBe('3h 30m focused across 7 sessions, up 320% on the week before')
  })
  it('top project by minutes (sessions without a task belong to Inbox)', () => {
    // Work = task A: 25 + 25 + 60 = 110.  Inbox = task B (25 + 25) + two task-less sessions (25 + 25) = 100.
    expect(r.topProject).toEqual({ name: 'Work', minutes: 110 })
  })
  it('xp: focus minutes plus 20 per task finished that week (no combos here)', () => {
    expect(r.xp).toBe(210 + 20)
  })
  it('xp adds 50 for each day that met the goal', () => {
    expect(weeklyRecap(D, TZ, goal(2), TODAY).xp).toBe(210 + 20 + 100) // Mon (2) and Wed (3) reached 2 sessions
  })
  it('last week is the previous Monday-Sunday, with nothing before it to compare', () => {
    const last = weeklyRecap(D, TZ, undefined, TODAY, 1)
    expect([last.from, last.to]).toEqual(['2026-05-04', '2026-05-10'])
    expect(last).toMatchObject({ minutes: 50, sessions: 2, deltaPct: null, tasksDone: 1 })
    expect(last.days.every((d) => !d.future)).toBe(true)
    expect(last.headline).toBe('50m focused across 2 sessions')
  })
  it('an empty week has a friendly headline and no best day', () => {
    const e = weeklyRecap(data([]), TZ, undefined, TODAY)
    expect(e).toMatchObject({ minutes: 0, sessions: 0, bestDay: null, topProject: null, deltaPct: null })
    expect(e.headline).toMatch(/quiet week/i)
  })
  it('uses the time zone for which day a session belongs to', () => {
    const late = data([ses('2026-05-17T22:30:00Z')]) // Sunday night in UTC, Monday 04:00 in Kolkata
    expect(weeklyRecap(late, TZ, undefined, '2026-05-17').days.at(-1)!.sessions).toBe(1)
    expect(weeklyRecap(late, 'Asia/Kolkata', undefined, '2026-05-18').days[0].sessions).toBe(1)
  })
})

describe('helpers', () => {
  it('formats minutes', () => { expect([fmtMinutes(0), fmtMinutes(45), fmtMinutes(60), fmtMinutes(125)]).toEqual(['0m', '45m', '1h 0m', '2h 5m']) })
  it('headline wording for up, down, flat and singular', () => {
    expect(headlineFor({ minutes: 30, sessions: 1, deltaPct: -20 }, 0)).toBe('30m focused across 1 session, down 20% on the week before')
    expect(headlineFor({ minutes: 60, sessions: 2, deltaPct: 0 }, 0)).toContain('the same as the week before')
  })
})
