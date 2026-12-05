// Detailed statistics. Like everything in reports/, these are pure functions of (data, time zone, range): no React,
// no store, no Date.now() (callers pass `today`), so each figure is unit-tested against a hand-built dataset.
//
// Conventions (same as compute.ts): a session belongs to the day it STARTED, only completed sessions count as focus
// time (abandoned ones feed "interrupted"), sessions without a task belong to Inbox, weeks start on Monday.
import { addDays } from '../time'
import {
  daysBetween, inRange, minuteOfDay, sessionDay, sessionsIn, weekStart, bucketKey,
  type Bucket, type Data, type DayRange,
} from './compute'
import type { Goal } from '../types'

const MIN = 60_000
const weekdayOf = (key: string) => (new Date(`${key}T00:00:00Z`).getUTCDay() + 6) % 7 // Mon = 0 .. Sun = 6
const clampEnd = (r: DayRange, today: string): DayRange => ({ from: r.from, to: r.to > today ? today : r.to })

function projectLookup(d: Data) {
  const task = new Map(d.tasks.map((t) => [t.id, t]))
  const names = new Map(d.projects.map((p) => [p.id, p.name]))
  return {
    ofSession: (taskId: string | null) => (taskId ? task.get(taskId)?.projectId ?? 'inbox' : 'inbox'),
    name: (id: string) => names.get(id) ?? (id === 'inbox' ? 'Inbox' : 'Deleted project'),
    task: (id: string | null) => (id ? task.get(id) : undefined),
  }
}
const matches = (projectId: string | undefined, pid: string) => !projectId || projectId === 'all' || projectId === pid

// ---------------------------------------------------------------------------------------------------------------------
// 1. Headline numbers for a range, and the same for the period just before it
export interface RangeDetail {
  sessions: number; minutes: number; interrupted: number
  completionRate: number | null // finished / (finished + given up)
  avgSessionMin: number; longestSessionMin: number
  activeDays: number; totalDays: number; consistency: number // share of days in the range with any focus
  avgPerActiveDay: number; avgPerDay: number
  bestDay: { day: string; minutes: number } | null // the day with the most focus time (the earlier one on a tie)
  goalDays: number | null // days that reached the daily goal (null when no goal is set)
  tasksDone: number
}

export function rangeDetail(d: Data, tz: string, range: DayRange, today: string, goal?: Goal, projectId?: string): RangeDetail {
  const r = clampEnd(range, today)
  const done = sessionsIn(d, tz, r, projectId), all = sessionsIn(d, tz, r, projectId, true)
  const perDay = new Map<string, { minutes: number; sessions: number }>()
  let minutes = 0, longest = 0
  for (const s of done) {
    const day = sessionDay(s, tz), m = s.durationMs / MIN
    const v = perDay.get(day) ?? { minutes: 0, sessions: 0 }; v.minutes += m; v.sessions++; perDay.set(day, v)
    minutes += m; longest = Math.max(longest, m)
  }
  const totalDays = Math.max(1, daysBetween(r.from, r.to)), activeDays = perDay.size
  let bestDay: { day: string; minutes: number } | null = null
  for (const [day, v] of [...perDay.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) if (!bestDay || v.minutes > bestDay.minutes) bestDay = { day, minutes: v.minutes }
  let goalDays: number | null = null
  if (goal && !goal.deleted && goal.target > 0) {
    goalDays = 0
    for (const v of perDay.values()) if ((goal.metric === 'minutes' ? v.minutes : v.sessions) >= goal.target) goalDays++
  }
  const tasksDone = d.tasks.filter((t) => !t.deleted && t.completedAt != null && matches(projectId, t.projectId ?? 'inbox') && inRange(dayOf(t.completedAt, tz), r)).length
  return {
    sessions: done.length, minutes, interrupted: all.length - done.length,
    completionRate: all.length ? done.length / all.length : null,
    avgSessionMin: done.length ? minutes / done.length : 0, longestSessionMin: longest,
    activeDays, totalDays, consistency: activeDays / totalDays,
    avgPerActiveDay: activeDays ? minutes / activeDays : 0, avgPerDay: minutes / totalDays, bestDay, goalDays, tasksDone,
  }
}

// the calendar day (in the user's zone) of an arbitrary timestamp
const dayFmt = new Map<string, Intl.DateTimeFormat>()
function dayOf(ts: number, tz: string) {
  let f = dayFmt.get(tz)
  if (!f) dayFmt.set(tz, (f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' })))
  return f.format(ts)
}

/** The period of the same length immediately before `range`. */
export function previousRange(range: DayRange): DayRange {
  const n = daysBetween(range.from, range.to)
  return { from: addDays(range.from, -n), to: addDays(range.from, -1) }
}

// Percentage change; null when there is nothing to compare with.
export const pctChange = (cur: number, prev: number) => (prev === 0 ? null : ((cur - prev) / prev) * 100)

// ---------------------------------------------------------------------------------------------------------------------
// 2. Focus time over the range, stacked by project
export interface StackedPoint { key: string; total: number; parts: Record<string, number> }
export interface Series { id: string; name: string; minutes: number }

const MAX_SERIES = 6 // the biggest projects get their own colour; the rest are merged into "Other"

export function trendByProject(d: Data, tz: string, range: DayRange, bucket: Bucket, projectId?: string): { points: StackedPoint[]; series: Series[] } {
  const proj = projectLookup(d)
  const points = new Map<string, StackedPoint>()
  const n = Math.min(daysBetween(range.from, range.to), 3660)
  for (let i = 0; i < n; i++) { const k = bucketKey(addDays(range.from, i), bucket); if (!points.has(k)) points.set(k, { key: k, total: 0, parts: {} }) }
  const totals = new Map<string, number>()
  const raw: { key: string; pid: string; m: number }[] = []
  for (const s of sessionsIn(d, tz, range, projectId)) {
    const pid = proj.ofSession(s.taskId), m = s.durationMs / MIN
    raw.push({ key: bucketKey(sessionDay(s, tz), bucket), pid, m }); totals.set(pid, (totals.get(pid) ?? 0) + m)
  }
  const ranked = [...totals.entries()].sort((a, b) => b[1] - a[1])
  const keep = new Set(ranked.slice(0, MAX_SERIES).map(([id]) => id))
  for (const r of raw) {
    const p = points.get(r.key); if (!p) continue
    const id = keep.has(r.pid) ? r.pid : 'other'
    p.parts[id] = (p.parts[id] ?? 0) + r.m; p.total += r.m
  }
  const series: Series[] = ranked.slice(0, MAX_SERIES).map(([id, minutes]) => ({ id, name: proj.name(id), minutes }))
  const other = ranked.slice(MAX_SERIES).reduce((a, [, m]) => a + m, 0)
  if (other > 0) series.push({ id: 'other', name: 'Other', minutes: other })
  return { points: [...points.values()], series }
}

/** Running total of focus minutes, one point per day. */
export function cumulative(d: Data, tz: string, range: DayRange, projectId?: string): { day: string; total: number }[] {
  const per = new Map<string, number>()
  for (const s of sessionsIn(d, tz, range, projectId)) { const k = sessionDay(s, tz); per.set(k, (per.get(k) ?? 0) + s.durationMs / MIN) }
  const out: { day: string; total: number }[] = []
  let run = 0
  for (let i = 0, n = Math.min(daysBetween(range.from, range.to), 3660); i < n; i++) { const day = addDays(range.from, i); run += per.get(day) ?? 0; out.push({ day, total: run }) }
  return out
}

// ---------------------------------------------------------------------------------------------------------------------
// 3. Time per project
export interface ProjectTime { id: string; name: string; minutes: number; sessions: number; share: number; tasksDone: number }

export function projectTimes(d: Data, tz: string, range: DayRange, projectId?: string): ProjectTime[] {
  const proj = projectLookup(d)
  const by = new Map<string, ProjectTime>()
  const row = (id: string) => by.get(id) ?? by.set(id, { id, name: proj.name(id), minutes: 0, sessions: 0, share: 0, tasksDone: 0 }).get(id)!
  let total = 0
  for (const s of sessionsIn(d, tz, range, projectId)) { const r = row(proj.ofSession(s.taskId)), m = s.durationMs / MIN; r.minutes += m; r.sessions++; total += m }
  for (const t of d.tasks) {
    if (t.deleted || t.completedAt == null || !matches(projectId, t.projectId ?? 'inbox')) continue
    if (inRange(dayOf(t.completedAt, tz), range)) row(t.projectId ?? 'inbox').tasksDone++
  }
  return [...by.values()].map((r) => ({ ...r, share: total ? r.minutes / total : 0 })).sort((a, b) => b.minutes - a.minutes || b.tasksDone - a.tasksDone)
}

// ---------------------------------------------------------------------------------------------------------------------
// 4. Weekly rhythm
export interface WeekdayStat { minutes: number; sessions: number; occurrences: number; avgMinutes: number }

export function weekdayStats(d: Data, tz: string, range: DayRange, today: string, projectId?: string): { days: WeekdayStat[]; best: number | null } {
  const r = clampEnd(range, today)
  const days: WeekdayStat[] = Array.from({ length: 7 }, () => ({ minutes: 0, sessions: 0, occurrences: 0, avgMinutes: 0 }))
  for (let i = 0, n = Math.min(daysBetween(r.from, r.to), 3660); i < n; i++) days[weekdayOf(addDays(r.from, i))].occurrences++
  for (const s of sessionsIn(d, tz, r, projectId)) { const w = days[weekdayOf(sessionDay(s, tz))]; w.minutes += s.durationMs / MIN; w.sessions++ }
  for (const w of days) w.avgMinutes = w.occurrences ? w.minutes / w.occurrences : 0
  let best: number | null = null
  days.forEach((w, i) => { if (w.minutes > 0 && (best === null || w.avgMinutes > days[best].avgMinutes)) best = i })
  return { days, best }
}

/** Minutes of focus by weekday (rows, Monday first) and hour of the day a session started (columns). */
export function punchCard(d: Data, tz: string, range: DayRange, projectId?: string): { grid: number[][]; max: number } {
  const grid = Array.from({ length: 7 }, () => Array<number>(24).fill(0))
  for (const s of sessionsIn(d, tz, range, projectId)) grid[weekdayOf(sessionDay(s, tz))][Math.floor(minuteOfDay(s.startedAt, tz) / 60)] += s.durationMs / MIN
  return { grid, max: Math.max(0, ...grid.flat()) }
}

// ---------------------------------------------------------------------------------------------------------------------
// 5. Session timeline: one row per day
export interface TimelineBlock { id: string; startMin: number; durMin: number; status: 'completed' | 'abandoned'; label: string; projectId: string }
export interface TimelineRow { day: string; minutes: number; blocks: TimelineBlock[] }

export function weekTimeline(d: Data, tz: string, endDay: string, days = 7, projectId?: string): TimelineRow[] {
  const proj = projectLookup(d)
  const range: DayRange = { from: addDays(endDay, -(days - 1)), to: endDay }
  const rows = new Map<string, TimelineRow>()
  for (let i = 0; i < days; i++) { const day = addDays(range.from, i); rows.set(day, { day, minutes: 0, blocks: [] }) }
  for (const s of sessionsIn(d, tz, range, projectId, true)) {
    const row = rows.get(sessionDay(s, tz)); if (!row) continue
    const status = (s.status ?? 'completed') === 'completed' ? 'completed' : 'abandoned'
    const block: TimelineBlock = {
      id: s.id, startMin: minuteOfDay(s.startedAt, tz), durMin: s.durationMs / MIN, status,
      label: proj.task(s.taskId)?.title ?? 'Focus', projectId: proj.ofSession(s.taskId),
    }
    row.blocks.push(block); if (status === 'completed') row.minutes += block.durMin
  }
  for (const r of rows.values()) r.blocks.sort((a, b) => a.startMin - b.startMin)
  return [...rows.values()]
}

// ---------------------------------------------------------------------------------------------------------------------
// 6. Month calendar
export interface CalendarCell { day: string; inMonth: boolean; minutes: number; sessions: number; isToday: boolean; future: boolean }

export function monthCalendar(d: Data, tz: string, month: string, today: string, projectId?: string): { weeks: CalendarCell[][]; minutes: number; sessions: number; activeDays: number } {
  const first = `${month}-01`
  const y = +month.slice(0, 4), m = +month.slice(5, 7)
  const last = addDays(m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`, -1) // the day before the 1st of next month
  const gridFrom = weekStart(first)
  const gridTo = addDays(weekStart(last), 6)
  const per = new Map<string, { minutes: number; sessions: number }>()
  for (const s of sessionsIn(d, tz, { from: gridFrom, to: gridTo }, projectId)) {
    const k = sessionDay(s, tz), v = per.get(k) ?? { minutes: 0, sessions: 0 }; v.minutes += s.durationMs / MIN; v.sessions++; per.set(k, v)
  }
  const weeks: CalendarCell[][] = []
  let minutes = 0, sessions = 0, activeDays = 0
  for (let day = gridFrom; day <= gridTo; day = addDays(day, 1)) {
    const v = per.get(day) ?? { minutes: 0, sessions: 0 }, inMonth = day >= first && day <= last
    if (inMonth) { minutes += v.minutes; sessions += v.sessions; if (v.sessions) activeDays++ }
    const week = weeks.at(-1)
    const cell: CalendarCell = { day, inMonth, minutes: v.minutes, sessions: v.sessions, isToday: day === today, future: day > today }
    if (!week || week.length === 7) weeks.push([cell]); else week.push(cell)
  }
  return { weeks, minutes, sessions, activeDays }
}

// ---------------------------------------------------------------------------------------------------------------------
// 7. How long are your sessions?
export interface LengthBucket { label: string; from: number; to: number; count: number }
const LENGTHS: [string, number, number][] = [['<15m', 0, 15], ['15–24m', 15, 25], ['25–29m', 25, 30], ['30–44m', 30, 45], ['45–59m', 45, 60], ['60m+', 60, Infinity]]

export function lengthHistogram(d: Data, tz: string, range: DayRange, projectId?: string): LengthBucket[] {
  const out = LENGTHS.map(([label, from, to]) => ({ label, from, to, count: 0 }))
  for (const s of sessionsIn(d, tz, range, projectId)) {
    const m = s.durationMs / MIN
    const b = out.find((x) => m >= x.from && m < x.to)
    if (b) b.count++
  }
  return out
}

// ---------------------------------------------------------------------------------------------------------------------
// 8. Where did the time go: top tasks
export interface TopTask { id: string; title: string; project: string; minutes: number; sessions: number; estimate: number; actual: number; completed: boolean }

export function topTasks(d: Data, tz: string, range: DayRange, projectId?: string, n = 8): TopTask[] {
  const proj = projectLookup(d)
  const by = new Map<string, { minutes: number; sessions: number }>()
  for (const s of sessionsIn(d, tz, range, projectId)) {
    if (!s.taskId) continue
    const v = by.get(s.taskId) ?? { minutes: 0, sessions: 0 }; v.minutes += s.durationMs / MIN; v.sessions++; by.set(s.taskId, v)
  }
  const actual = new Map<string, number>() // all-time finished pomodoros, to compare with the estimate
  for (const s of d.sessions) if (!s.deleted && s.taskId && (s.status ?? 'completed') === 'completed') actual.set(s.taskId, (actual.get(s.taskId) ?? 0) + 1)
  return [...by.entries()].flatMap(([id, v]) => {
    const t = proj.task(id)
    return t && !t.deleted ? [{ id, title: t.title, project: proj.name(t.projectId ?? 'inbox'), minutes: v.minutes, sessions: v.sessions, estimate: t.estimate, actual: actual.get(id) ?? 0, completed: t.completed }] : []
  }).sort((a, b) => b.minutes - a.minutes).slice(0, n)
}

// ---------------------------------------------------------------------------------------------------------------------
// 9. Plain-language findings
const DAY_NAMES = ['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays']
const fmt = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h ${Math.round(m % 60)}m` : `${Math.round(m)}m`)

export function insights(i: { cur: RangeDetail; prev: RangeDetail; weekday: { days: WeekdayStat[]; best: number | null }; bestHour: number | null; projects: ProjectTime[]; label: string }): string[] {
  const out: string[] = []
  const { cur, prev, weekday, bestHour, projects, label } = i
  if (cur.sessions === 0) return ['No focus sessions in this period yet.']
  const delta = pctChange(cur.minutes, prev.minutes)
  if (delta !== null && Math.abs(delta) >= 5) out.push(`Your focus time is ${delta > 0 ? 'up' : 'down'} ${Math.round(Math.abs(delta))}% on the previous ${label}.`)
  if (weekday.best !== null) out.push(`${DAY_NAMES[weekday.best]} are your strongest day: ${fmt(weekday.days[weekday.best].avgMinutes)} on average.`)
  if (bestHour !== null) out.push(`You focus best around ${String(bestHour).padStart(2, '0')}:00.`)
  out.push(`You focused on ${cur.activeDays} of ${cur.totalDays} days (${Math.round(cur.consistency * 100)}%).`)
  if (cur.completionRate !== null && cur.interrupted > 0) out.push(`You finished ${Math.round(cur.completionRate * 100)}% of the sessions you started.`)
  else if (cur.completionRate === 1 && cur.sessions >= 5) out.push('You finished every session you started. Nicely done.')
  if (projects[0] && projects[0].share >= 0.4 && projects.length > 1) out.push(`${projects[0].name} took ${Math.round(projects[0].share * 100)}% of your focus time.`)
  return out.slice(0, 6)
}
