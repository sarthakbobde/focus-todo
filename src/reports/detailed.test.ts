import { describe, expect, it } from 'vitest'
import type { Data } from './compute'
import {
  cumulative, insights, lengthHistogram, monthCalendar, pctChange, previousRange, projectTimes, punchCard, rangeDetail, topTasks,
  trendByProject, weekTimeline, weekdayStats,
} from './detailed'
import type { Goal, Session, Task } from '../types'

const TZ = 'UTC', MIN = 60_000
const at = (iso: string) => Date.parse(iso)
let n = 0
const ses = (iso: string, o: Partial<Session> = {}): Session => ({ id: `d${n++}`, taskId: null, startedAt: at(iso), durationMs: 25 * MIN, status: 'completed', updatedAt: 0, ...o })
const task = (id: string, o: Partial<Task> = {}): Task => ({ id, title: `Task ${id}`, projectId: 'work', estimate: 2, priority: 0, dueDate: null, completed: false, completedAt: null, createdAt: 0, updatedAt: 0, ...o })

// Hand-built fortnight. Range 2026-05-04 (Mon) .. 2026-05-17 (Sun); "today" is the 17th.
//  Mon 04  09:00 A 25
//  Tue 05  09:00 A 25 | 14:00 B 25
//  Wed 06  09:00 B 60
//  Mon 11  09:00 A 25 | 10:00 A 25 | 21:30 B abandoned 10
//  Tue 12  09:00 A 40
//  Thu 14  22:00 B 25
//  Sat 16  08:00 (no task) 25
// completed: 9 sessions, 275 min over 7 active days. work (task A) = 140, study (task B) = 110, inbox = 25.
const D: Data = {
  projects: [{ id: 'inbox', name: 'Inbox', updatedAt: 0 }, { id: 'work', name: 'Work', updatedAt: 0 }, { id: 'study', name: 'Study', updatedAt: 0 }],
  tasks: [task('A', { estimate: 5, completed: true, completedAt: at('2026-05-12T12:00:00Z') }), task('B', { projectId: 'study', estimate: 2 }), task('gone', { deleted: true })],
  sessions: [
    ses('2026-05-04T09:00:00Z', { taskId: 'A' }),
    ses('2026-05-05T09:00:00Z', { taskId: 'A' }), ses('2026-05-05T14:00:00Z', { taskId: 'B' }),
    ses('2026-05-06T09:00:00Z', { taskId: 'B', durationMs: 60 * MIN }),
    ses('2026-05-11T09:00:00Z', { taskId: 'A' }), ses('2026-05-11T10:00:00Z', { taskId: 'A' }), ses('2026-05-11T21:30:00Z', { taskId: 'B', status: 'abandoned', durationMs: 10 * MIN }),
    ses('2026-05-12T09:00:00Z', { taskId: 'A', durationMs: 40 * MIN }),
    ses('2026-05-14T22:00:00Z', { taskId: 'B' }),
    ses('2026-05-16T08:00:00Z'),
    ses('2026-05-14T09:00:00Z', { deleted: true }), // tombstoned: must never count
  ],
}
const R = { from: '2026-05-04', to: '2026-05-17' }, TODAY = '2026-05-17'
const goal = (target: number): Goal => ({ id: 'daily', metric: 'pomodoros', target, updatedAt: 0 })

describe('rangeDetail', () => {
  const r = rangeDetail(D, TZ, R, TODAY)
  it('headline numbers', () => {
    expect(r).toMatchObject({ sessions: 9, interrupted: 1, activeDays: 7, totalDays: 14, longestSessionMin: 60, tasksDone: 1 })
    expect(r.minutes).toBe(275); expect(r.avgSessionMin).toBeCloseTo(275 / 9)
    expect(r.avgPerActiveDay).toBeCloseTo(275 / 7); expect(r.avgPerDay).toBeCloseTo(275 / 14); expect(r.consistency).toBeCloseTo(0.5)
    expect(r.completionRate).toBeCloseTo(0.9) // 9 finished of 10 started
    expect(r.goalDays).toBeNull() // no goal set
  })
  it('finds the best day, and on a tie the earlier date wins', () => {
    expect(r.bestDay).toEqual({ day: '2026-05-06', minutes: 60 }) // the day with the 60-minute session
    const tie = { ...D, sessions: [ses('2026-05-12T09:00:00Z'), ses('2026-05-08T09:00:00Z')] }
    expect(rangeDetail(tie, TZ, R, TODAY).bestDay).toEqual({ day: '2026-05-08', minutes: 25 })
    expect(rangeDetail({ ...D, sessions: [] }, TZ, R, TODAY).bestDay).toBeNull()
  })
  it('counts goal days only when a goal is set', () => {
    expect(rangeDetail(D, TZ, R, TODAY, goal(2)).goalDays).toBe(2) // 05-05 (2 sessions) and 05-11 (2)
    expect(rangeDetail(D, TZ, R, TODAY, goal(1)).goalDays).toBe(7)
  })
  it('does not count days that have not happened yet', () => {
    expect(rangeDetail(D, TZ, { from: '2026-05-11', to: '2026-05-31' }, '2026-05-17').totalDays).toBe(7)
  })
  it('filters by project', () => {
    expect(rangeDetail(D, TZ, R, TODAY, undefined, 'work')).toMatchObject({ sessions: 5, minutes: 140, activeDays: 4 })
  })
  it('is empty-safe', () => {
    expect(rangeDetail({ ...D, sessions: [], tasks: [] }, TZ, R, TODAY)).toMatchObject({ sessions: 0, minutes: 0, completionRate: null, avgSessionMin: 0, avgPerActiveDay: 0, activeDays: 0 })
  })
  it('compares with the period of equal length just before', () => {
    expect(previousRange(R)).toEqual({ from: '2026-04-20', to: '2026-05-03' })
    expect(pctChange(275, 0)).toBeNull(); expect(pctChange(150, 100)).toBe(50); expect(pctChange(50, 100)).toBe(-50)
  })
})

describe('trendByProject', () => {
  const t = trendByProject(D, TZ, R, 'day')
  it('zero-fills every day and stacks minutes by project', () => {
    expect(t.points).toHaveLength(14)
    const may5 = t.points.find((p) => p.key === '2026-05-05')!
    expect(may5.parts).toEqual({ work: 25, study: 25 }); expect(may5.total).toBe(50)
    expect(t.points.find((p) => p.key === '2026-05-13')!.total).toBe(0)
  })
  it('lists projects biggest first, with totals that add up', () => {
    expect(t.series.map((s) => [s.id, s.minutes])).toEqual([['work', 140], ['study', 110], ['inbox', 25]])
    expect(t.points.reduce((a, p) => a + p.total, 0)).toBe(275)
  })
  it('merges small projects into "Other" beyond six', () => {
    const projects = Array.from({ length: 9 }, (_, i) => ({ id: `p${i}`, name: `P${i}`, updatedAt: 0 }))
    const tasks = projects.map((p, i) => task(`t${i}`, { projectId: p.id }))
    const sessions = projects.flatMap((_, i) => Array.from({ length: 9 - i }, (_, k) => ses(`2026-05-0${1 + (k % 9)}T0${i % 9}:00:00Z`, { taskId: `t${i}` })))
    const r = trendByProject({ projects, tasks, sessions }, TZ, { from: '2026-05-01', to: '2026-05-09' }, 'day')
    expect(r.series).toHaveLength(7); expect(r.series.at(-1)!.id).toBe('other')
    expect(r.series.reduce((a, s) => a + s.minutes, 0)).toBeCloseTo(r.points.reduce((a, p) => a + p.total, 0))
  })
  it('buckets by week', () => {
    expect(trendByProject(D, TZ, R, 'week').points.map((p) => [p.key, p.total])).toEqual([['2026-05-04', 135], ['2026-05-11', 140]])
  })
})

describe('cumulative', () => {
  it('is a running total ending at the overall total', () => {
    const c = cumulative(D, TZ, R)
    expect(c).toHaveLength(14); expect(c[0]).toEqual({ day: '2026-05-04', total: 25 }); expect(c[2].total).toBe(135); expect(c.at(-1)!.total).toBe(275)
    expect(c.every((p, i) => i === 0 || p.total >= c[i - 1].total)).toBe(true)
  })
})

describe('projectTimes', () => {
  it('ranks projects with share, sessions and finished tasks', () => {
    const p = projectTimes(D, TZ, R)
    expect(p.map((x) => [x.name, x.minutes, x.sessions])).toEqual([['Work', 140, 5], ['Study', 110, 3], ['Inbox', 25, 1]])
    expect(p[0].share).toBeCloseTo(140 / 275); expect(p.reduce((a, x) => a + x.share, 0)).toBeCloseTo(1)
    expect(p[0].tasksDone).toBe(1) // task A finished on the 12th
  })
})

describe('weekly rhythm', () => {
  const w = weekdayStats(D, TZ, R, TODAY)
  it('averages per occurrence of each weekday in the range (Monday first)', () => {
    expect(w.days.map((x) => x.occurrences)).toEqual([2, 2, 2, 2, 2, 2, 2])
    expect(w.days.map((x) => x.minutes)).toEqual([75, 90, 60, 25, 0, 25, 0])
    expect(w.days[1].avgMinutes).toBe(45); expect(w.days[0].avgMinutes).toBe(37.5)
  })
  it('the best weekday is the one with the highest average', () => expect(w.best).toBe(1)) // Tuesday
  it('no best weekday without data', () => expect(weekdayStats({ ...D, sessions: [] }, TZ, R, TODAY).best).toBeNull())

  it('punch card: weekday by start hour', () => {
    const p = punchCard(D, TZ, R)
    expect(p.grid[0][9]).toBe(50); expect(p.grid[0][10]).toBe(25) // Mondays 09:00 (two) and 10:00
    expect(p.grid[1][9]).toBe(65); expect(p.grid[1][14]).toBe(25) // Tuesdays
    expect(p.grid[2][9]).toBe(60); expect(p.grid[3][22]).toBe(25); expect(p.grid[5][8]).toBe(25)
    expect(p.grid[0][21]).toBe(0) // the abandoned 21:30 session is not focus time
    expect(p.max).toBe(65); expect(p.grid.flat().reduce((a, b) => a + b, 0)).toBe(275)
  })
})

describe('weekTimeline', () => {
  const rows = weekTimeline(D, TZ, '2026-05-12', 7)
  it('has one row per day ending on the chosen day, blocks in time order', () => {
    expect(rows.map((r) => r.day)).toEqual(['2026-05-06', '2026-05-07', '2026-05-08', '2026-05-09', '2026-05-10', '2026-05-11', '2026-05-12'])
    const mon = rows.find((r) => r.day === '2026-05-11')!
    expect(mon.blocks.map((b) => [b.startMin, b.status])).toEqual([[540, 'completed'], [600, 'completed'], [1290, 'abandoned']])
    expect(mon.minutes).toBe(50) // the abandoned block is drawn but is not focus time
  })
  it('labels blocks with the task and keeps the project', () => {
    const b = rows[0].blocks[0]; expect(b).toMatchObject({ label: 'Task B', projectId: 'study', durMin: 60 })
  })
  it('days without sessions are empty rows, not missing', () => expect(rows.find((r) => r.day === '2026-05-08')).toEqual({ day: '2026-05-08', minutes: 0, blocks: [] }))
})

describe('monthCalendar', () => {
  const c = monthCalendar(D, TZ, '2026-05', TODAY)
  it('is a Monday-first grid of whole weeks that covers the month', () => {
    expect(c.weeks.every((w) => w.length === 7)).toBe(true); expect(c.weeks).toHaveLength(5)
    expect(c.weeks[0][0].day).toBe('2026-04-27'); expect(c.weeks[0][0].inMonth).toBe(false)
    expect(c.weeks[0][4]).toMatchObject({ day: '2026-05-01', inMonth: true })
    expect(c.weeks.flat().filter((x) => x.inMonth)).toHaveLength(31)
  })
  it('puts focus time and the today / future markers on the right cells', () => {
    const cell = (day: string) => c.weeks.flat().find((x) => x.day === day)!
    expect(cell('2026-05-05')).toMatchObject({ minutes: 50, sessions: 2, isToday: false, future: false })
    expect(cell('2026-05-17')).toMatchObject({ isToday: true, future: false }); expect(cell('2026-05-18').future).toBe(true)
  })
  it('month totals', () => expect(c).toMatchObject({ minutes: 275, sessions: 9, activeDays: 7 }))
  it('handles December (year rollover) and a month starting on Monday', () => {
    expect(monthCalendar(D, TZ, '2026-12', TODAY).weeks.flat().filter((x) => x.inMonth)).toHaveLength(31)
    expect(monthCalendar(D, TZ, '2026-06', TODAY).weeks[0][0]).toMatchObject({ day: '2026-06-01', inMonth: true }) // 1 June 2026 is a Monday
  })
})

describe('lengthHistogram', () => {
  it('buckets finished sessions by length', () => {
    const h = lengthHistogram(D, TZ, R)
    expect(h.map((b) => [b.label, b.count])).toEqual([['<15m', 0], ['15–24m', 0], ['25–29m', 7], ['30–44m', 1], ['45–59m', 0], ['60m+', 1]])
    expect(h.reduce((a, b) => a + b.count, 0)).toBe(9)
  })
})

describe('topTasks', () => {
  it('ranks tasks by focus time, with estimate against all-time actual', () => {
    const t = topTasks(D, TZ, R)
    expect(t.map((x) => [x.title, x.minutes, x.sessions, x.estimate, x.actual])).toEqual([['Task A', 140, 5, 5, 5], ['Task B', 110, 3, 2, 3]])
    expect(t[0]).toMatchObject({ project: 'Work', completed: true })
  })
  it('limits the list and ignores sessions without a task', () => expect(topTasks(D, TZ, R, undefined, 1)).toHaveLength(1))
})

describe('insights', () => {
  const cur = rangeDetail(D, TZ, R, TODAY), prevBase = rangeDetail(D, TZ, previousRange(R), TODAY)
  const base = { cur, prev: prevBase, weekday: weekdayStats(D, TZ, R, TODAY), bestHour: 9, projects: projectTimes(D, TZ, R), label: '14 days' }
  it('says the useful things in plain language', () => {
    const out = insights(base)
    expect(out).toContain('Tuesdays are your strongest day: 45m on average.')
    expect(out).toContain('You focus best around 09:00.')
    expect(out).toContain('You focused on 7 of 14 days (50%).')
    expect(out).toContain('You finished 90% of the sessions you started.')
    expect(out).toContain('Work took 51% of your focus time.')
  })
  it('mentions a change only when there is something to compare with and it is meaningful', () => {
    expect(insights(base).some((s) => /up|down/.test(s))).toBe(false) // nothing in the previous period
    expect(insights({ ...base, prev: { ...cur, minutes: 100 } }).join(' ')).toContain('up 175% on the previous 14 days')
    expect(insights({ ...base, prev: { ...cur, minutes: 274 } }).some((s) => /up|down/.test(s))).toBe(false) // under 5%
  })
  it('has a friendly line for an empty period', () => expect(insights({ ...base, cur: { ...cur, sessions: 0 } })).toEqual(['No focus sessions in this period yet.']))
})
