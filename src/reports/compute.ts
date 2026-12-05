// Pure report functions: (data, time zone, range) -> numbers. No React, no store, no Date.now()
// (callers pass `now`), so every figure is unit-testable against a hand-built dataset.
//
// Conventions
// - A session belongs to the calendar day (in the user's zone) on which it STARTED.
// - Only status 'completed' sessions count toward KPIs; abandoned ones feed "interrupted".
// - Sessions without a task belong to the 'inbox' project.
// - Weeks start on Monday.
import { addDays, dayKey } from '../time'
import type { Goal, Project, Session, Task } from '../types'

export interface Data { sessions: Session[]; tasks: Task[]; projects: Project[] }
export interface DayRange { from: string; to: string } // inclusive 'YYYY-MM-DD'
export type Bucket = 'day' | 'week' | 'month'

const MIN = 60_000
const isCompleted = (x: Session) => (x.status ?? 'completed') === 'completed'
const liveSessions = (d: Data) => d.sessions.filter((x) => !x.deleted)
const liveTasks = (d: Data) => d.tasks.filter((t) => !t.deleted)
// A session's local day never changes, but every report needs it for every session. Computing it once per
// (session object, zone) instead of once per report took a 50k-session history from ~60 s to well under a second.
// WeakMap: entries disappear with the session objects, so there is nothing to invalidate or leak.
const dayCache = new Map<string, WeakMap<object, string>>()
export function sessionDay(x: Session, tz: string): string {
  let m = dayCache.get(tz)
  if (!m) dayCache.set(tz, (m = new WeakMap()))
  let k = m.get(x)
  if (k === undefined) m.set(x, (k = dayKey(x.startedAt, tz)))
  return k
}
export const inRange = (k: string, r: DayRange) => k >= r.from && k <= r.to // keys sort lexicographically

function projectOfTask(d: Data) {
  const m = new Map(d.tasks.map((t) => [t.id, t.projectId ?? 'inbox']))
  return (taskId: string | null) => (taskId ? m.get(taskId) ?? 'inbox' : 'inbox')
}
const matches = (projectId: string | undefined, pid: string) => !projectId || projectId === 'all' || projectId === pid

export function sessionsIn(d: Data, tz: string, r: DayRange, projectId?: string, includeAbandoned = false) {
  const proj = projectOfTask(d)
  return liveSessions(d).filter(
    (x) => (includeAbandoned || isCompleted(x)) && inRange(sessionDay(x, tz), r) && matches(projectId, proj(x.taskId)),
  )
}

// ---------- Overview KPIs ----------
export interface Kpi { pomodoros: number; focusMin: number; tasksCompleted: number; interrupted: number }

export function kpi(d: Data, tz: string, r: DayRange, projectId?: string): Kpi {
  const done = sessionsIn(d, tz, r, projectId)
  const all = sessionsIn(d, tz, r, projectId, true)
  const tasksCompleted = liveTasks(d).filter(
    (t) => t.completedAt != null && inRange(dayKey(t.completedAt, tz), r) && matches(projectId, t.projectId ?? 'inbox'),
  ).length
  return {
    pomodoros: done.length,
    focusMin: done.reduce((a, x) => a + x.durationMs, 0) / MIN,
    tasksCompleted,
    interrupted: all.length - done.length,
  }
}

const dowMon0 = (key: string) => (new Date(`${key}T00:00:00Z`).getUTCDay() + 6) % 7 // Mon=0..Sun=6
export const weekStart = (key: string) => addDays(key, -dowMon0(key))
const monthStart = (key: string) => `${key.slice(0, 8)}01`
const lastDom = (key: string) => new Date(Date.UTC(+key.slice(0, 4), +key.slice(5, 7), 0)).getUTCDate()

export type Period = 'today' | 'week' | 'month'

// "So far" ranges plus the matching span of the previous period (same elapsed length), so the
// comparison is like for like: Mon-Wed this week vs Mon-Wed last week, not vs a full week.
export function period(p: Period, today: string): { current: DayRange; previous: DayRange } {
  if (p === 'today') return { current: { from: today, to: today }, previous: { from: addDays(today, -1), to: addDays(today, -1) } }
  if (p === 'week') {
    const from = weekStart(today)
    return { current: { from, to: today }, previous: { from: addDays(from, -7), to: addDays(today, -7) } }
  }
  const from = monthStart(today)
  const prevFrom = monthStart(addDays(from, -1))
  const dom = +today.slice(8)
  const prevTo = `${prevFrom.slice(0, 8)}${String(Math.min(dom, lastDom(prevFrom))).padStart(2, '0')}`
  return { current: { from, to: today }, previous: { from: prevFrom, to: prevTo } }
}

// Percentage change; null when the previous value is 0 (a % of nothing is meaningless).
export const delta = (cur: number, prev: number) => (prev === 0 ? null : ((cur - prev) / prev) * 100)

// ---------- Trend ----------
export interface TrendPoint { key: string; label: string; min: number; pomodoros: number; tasks: number }

export function bucketKey(day: string, b: Bucket) {
  return b === 'day' ? day : b === 'week' ? weekStart(day) : day.slice(0, 7)
}
export function autoBucket(r: DayRange): Bucket {
  const days = daysBetween(r.from, r.to)
  return days <= 31 ? 'day' : days <= 183 ? 'week' : 'month'
}
export function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1
}

export function trend(d: Data, tz: string, r: DayRange, bucket: Bucket, projectId?: string): TrendPoint[] {
  const pts = new Map<string, TrendPoint>()
  const n = Math.min(daysBetween(r.from, r.to), 3660) // zero-fill so gaps show as empty bars
  for (let i = 0; i < n; i++) {
    const k = bucketKey(addDays(r.from, i), bucket)
    if (!pts.has(k)) pts.set(k, { key: k, label: k, min: 0, pomodoros: 0, tasks: 0 })
  }
  for (const x of sessionsIn(d, tz, r, projectId)) {
    const p = pts.get(bucketKey(sessionDay(x, tz), bucket))
    if (p) { p.min += x.durationMs / MIN; p.pomodoros += 1 }
  }
  for (const t of liveTasks(d)) {
    if (t.completedAt == null || !matches(projectId, t.projectId ?? 'inbox')) continue
    const day = dayKey(t.completedAt, tz)
    if (inRange(day, r)) pts.get(bucketKey(day, bucket))!.tasks += 1
  }
  return [...pts.values()]
}

// ---------- Distribution ----------
export interface Slice { id: string; label: string; min: number; pomodoros: number }

export function distribution(d: Data, tz: string, r: DayRange, by: 'project' | 'task', projectId?: string): Slice[] {
  const proj = projectOfTask(d)
  const names = by === 'project'
    ? new Map(d.projects.map((p) => [p.id, p.name]))
    : new Map(d.tasks.map((t) => [t.id, t.title]))
  const out = new Map<string, Slice>()
  for (const x of sessionsIn(d, tz, r, projectId)) {
    const id = by === 'project' ? proj(x.taskId) : x.taskId ?? '_none'
    const label = id === '_none' ? 'No task' : names.get(id) ?? (id === 'inbox' ? 'Inbox' : 'Deleted')
    const s = out.get(id) ?? { id, label, min: 0, pomodoros: 0 }
    s.min += x.durationMs / MIN; s.pomodoros += 1
    out.set(id, s)
  }
  return [...out.values()].sort((a, b) => b.min - a.min)
}

// ---------- Timeline (one day) ----------
export interface Block { id: string; startMin: number; durMin: number; status: Session['status']; label: string }

const minuteFormatters = new Map<string, Intl.DateTimeFormat>()
export function minuteOfDay(ts: number, tz: string) {
  let f = minuteFormatters.get(tz)
  if (!f) minuteFormatters.set(tz, (f = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })))
  const parts = f.formatToParts(ts)
  const get = (t: string) => +parts.find((p) => p.type === t)!.value
  return get('hour') * 60 + get('minute')
}

export function timeline(d: Data, tz: string, day: string, projectId?: string): Block[] {
  const titles = new Map(d.tasks.map((t) => [t.id, t.title]))
  return sessionsIn(d, tz, { from: day, to: day }, projectId, true)
    .map((x) => ({
      id: x.id, startMin: minuteOfDay(x.startedAt, tz), durMin: x.durationMs / MIN,
      status: x.status ?? 'completed', label: (x.taskId && titles.get(x.taskId)) || 'Focus',
    }))
    .sort((a, b) => a.startMin - b.startMin)
}

// ---------- Heatmap + best hour ----------
export interface HeatCell { key: string; min: number }

/** Focus minutes per day over whole weeks ending with the current one: the last `days` days (30 by default), padded back to a Monday. */
export function heatmap(d: Data, tz: string, today: string, projectId?: string, days = 30): { cells: HeatCell[]; max: number } {
  const from = weekStart(addDays(today, -(Math.max(1, days) - 1)))
  const per = new Map<string, number>()
  for (const x of sessionsIn(d, tz, { from, to: today }, projectId)) {
    const k = sessionDay(x, tz)
    per.set(k, (per.get(k) ?? 0) + x.durationMs / MIN)
  }
  const cells: HeatCell[] = []
  for (let k = from; k <= today; k = addDays(k, 1)) cells.push({ key: k, min: per.get(k) ?? 0 })
  return { cells, max: Math.max(0, ...cells.map((c) => c.min)) }
}

// Focus minutes by hour a session STARTED (a 25-min block is not split across hours; good enough for a "best hour" hint).
export function byHour(d: Data, tz: string, r: DayRange, projectId?: string): number[] {
  const h = Array<number>(24).fill(0)
  for (const x of sessionsIn(d, tz, r, projectId)) h[Math.floor(minuteOfDay(x.startedAt, tz) / 60)] += x.durationMs / MIN
  return h
}

// ---------- Goals and streaks ----------
export function dailyValues(d: Data, tz: string, metric: Goal['metric'], r: DayRange, projectId?: string) {
  const m = new Map<string, number>()
  for (const x of sessionsIn(d, tz, r, projectId)) {
    const k = sessionDay(x, tz)
    m.set(k, (m.get(k) ?? 0) + (metric === 'minutes' ? x.durationMs / MIN : 1))
  }
  return m
}

// A day "counts" when it reaches the goal (or has any focus when no goal is set).
// The current streak is not broken by a today that has not qualified *yet*.
export function streaks(d: Data, tz: string, today: string, goal?: Goal, projectId?: string) {
  const metric = goal?.metric ?? 'pomodoros'
  const target = goal && goal.target > 0 ? goal.target : 1
  const vals = dailyValues(d, tz, metric, { from: '0000-01-01', to: today }, projectId)
  const ok = (k: string) => (vals.get(k) ?? 0) >= target

  let current = 0
  for (let k = ok(today) ? today : addDays(today, -1); ok(k); k = addDays(k, -1)) current++

  let longest = 0, run = 0, prev = ''
  for (const k of [...vals.keys()].sort()) {
    if (!ok(k)) { run = 0; prev = ''; continue }
    run = prev && addDays(prev, 1) === k ? run + 1 : 1
    prev = k
    longest = Math.max(longest, run)
  }
  return { current, longest }
}

// ---------- Task efficiency ----------
export interface Efficiency { id: string; title: string; estimate: number; actual: number }

export function efficiency(d: Data, projectId?: string): { rows: Efficiency[]; ratio: number | null } {
  const actual = new Map<string, number>()
  for (const x of liveSessions(d)) if (isCompleted(x) && x.taskId) actual.set(x.taskId, (actual.get(x.taskId) ?? 0) + 1)
  const rows = liveTasks(d)
    .filter((t) => t.estimate > 0 && (t.completed || actual.has(t.id)) && matches(projectId, t.projectId ?? 'inbox'))
    .map((t) => ({ id: t.id, title: t.title, estimate: t.estimate, actual: actual.get(t.id) ?? 0 }))
  const est = rows.reduce((a, r) => a + r.estimate, 0)
  return { rows, ratio: est ? rows.reduce((a, r) => a + r.actual, 0) / est : null }
}

// Earliest day with any data, for the "All time" range.
export function firstDay(d: Data, tz: string, today: string) {
  const ts = [...liveSessions(d).map((x) => x.startedAt), ...liveTasks(d).map((t) => t.createdAt)]
  return ts.length ? dayKey(Math.min(...ts), tz) : today
}
