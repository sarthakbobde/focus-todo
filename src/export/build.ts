// Turns report data into plain sheet definitions. No exceljs here, so it is cheap to unit test and
// shared by the xlsx and CSV writers.
import { progress } from '../taskDetails'
import {
  autoBucket, byHour, daysBetween, distribution, kpi, minuteOfDay, sessionsIn, streaks, trend,
  type Data, type DayRange,
} from '../reports/compute'
import {
  cumulative, insights, lengthHistogram, pctChange, previousRange, projectTimes, punchCard, rangeDetail, topTasks, trendByProject, weekdayStats,
} from '../reports/detailed'
import { addDays, dayKey } from '../time'
import type { Goal } from '../types'

export type Cell = string | number | Date | null
export interface Column { header: string; width: number; fmt?: 'date' | 'datetime' | 'minutes' | 'int' | 'percent' }
export interface Sheet { name: string; columns: Column[]; rows: Cell[][] }

// Excel dates carry no time zone. To make a cell *display* the user's local wall-clock time, build a
// Date whose UTC fields equal the local fields (exceljs serialises Dates as UTC).
export function wallClock(ts: number, tz: string): Date {
  const p = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(ts)
  const g = (t: string) => +p.find((x) => x.type === t)!.value
  return new Date(Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second')))
}
const dateOnly = (key: string) => new Date(`${key}T00:00:00Z`)
const r1 = (n: number) => Math.round(n * 10) / 10
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const PRIORITY = ['None', 'Low', 'Medium', 'High']

export interface BuildOpts { data: Data; tz: string; range: DayRange; projectId: string; goal?: Goal; today: string }

export function buildSheets({ data, tz, range, projectId, goal, today }: BuildOpts): Sheet[] {
  const pid = projectId === 'all' ? undefined : projectId
  const projName = new Map(data.projects.map((p) => [p.id, p.name]))
  const taskById = new Map(data.tasks.map((t) => [t.id, t]))
  const projOfTask = (id: string | null) => (id ? taskById.get(id)?.projectId ?? 'inbox' : 'inbox')
  const nameOf = (id: string) => projName.get(id) ?? (id === 'inbox' ? 'Inbox' : 'Deleted project')

  const k = kpi(data, tz, range, pid)
  const days = daysBetween(range.from, range.to)
  const st = streaks(data, tz, today, goal, pid)

  const prevRange = previousRange(range)
  const cur = rangeDetail(data, tz, range, today, goal, pid), prev = rangeDetail(data, tz, prevRange, today, goal, pid)
  const change = pctChange(cur.minutes, prev.minutes)
  const pct = (f: number) => `${(f * 100).toFixed(1)}%`
  const weekday = weekdayStats(data, tz, range, today, pid)
  const projT = projectTimes(data, tz, range, pid)
  const hours = byHour(data, tz, range, pid)
  const bestHour = hours.some((v) => v > 0) ? hours.reduce((bi, v, i, a) => (v > a[bi] ? i : bi), 0) : null
  const label = days > 400 ? 'period' : `${days} days`

  const summary: Sheet = {
    name: 'Summary',
    columns: [{ header: 'Metric', width: 28 }, { header: 'Value', width: 24 }],
    rows: [
      ['Range from', dateOnly(range.from)], ['Range to', dateOnly(range.to)],
      ['Project', pid ? nameOf(pid) : 'All projects'], ['Time zone', tz],
      ['Pomodoros completed', k.pomodoros], ['Focus minutes', Math.round(k.focusMin * 10) / 10],
      ['Tasks completed', k.tasksCompleted], ['Interrupted sessions', k.interrupted],
      ['Average focus minutes per day', Math.round((k.focusMin / days) * 10) / 10],
      ['Current streak (days)', st.current], ['Longest streak (days)', st.longest],
      ['Daily goal', goal && goal.target > 0 ? `${goal.target} ${goal.metric}` : 'Not set'],
      ['Active days', `${cur.activeDays} of ${cur.totalDays}`], ['Consistency', pct(cur.consistency)],
      ['Average minutes per active day', r1(cur.avgPerActiveDay)], ['Completion rate', cur.completionRate == null ? 'n/a' : pct(cur.completionRate)],
      ['Average session (min)', r1(cur.avgSessionMin)], ['Longest session (min)', r1(cur.longestSessionMin)],
      ['Best day', cur.bestDay ? `${cur.bestDay.day} (${r1(cur.bestDay.minutes)} min)` : 'n/a'],
      ['Days the goal was reached', cur.goalDays ?? 'n/a'],
      ['Previous period from', dateOnly(prevRange.from)], ['Previous period to', dateOnly(prevRange.to)],
      ['Previous period focus minutes', r1(prev.minutes)], ['Change in focus minutes', change == null ? 'n/a' : `${change >= 0 ? '+' : ''}${change.toFixed(1)}%`],
    ],
  }

  const notes: Sheet = {
    name: 'Insights', columns: [{ header: 'Insight', width: 90 }],
    rows: insights({ cur, prev, weekday, bestHour, projects: projT, label }).map((n) => [n]),
  }

  const all = sessionsIn(data, tz, range, pid, true)
  const interruptedPerDay = new Map<string, number>()
  for (const x of all) if ((x.status ?? 'completed') === 'abandoned') {
    const d = dayKey(x.startedAt, tz); interruptedPerDay.set(d, (interruptedPerDay.get(d) ?? 0) + 1)
  }
  const cum = new Map(cumulative(data, tz, range, pid).map((c) => [c.day, c.total]))
  const daily: Sheet = {
    name: 'Daily',
    columns: [
      { header: 'Date', width: 13, fmt: 'date' }, { header: 'Pomodoros', width: 11, fmt: 'int' }, { header: 'Focus minutes', width: 14, fmt: 'minutes' },
      { header: 'Tasks completed', width: 16, fmt: 'int' }, { header: 'Interrupted', width: 12, fmt: 'int' },
      { header: 'Cumulative focus minutes', width: 24, fmt: 'minutes' },
    ],
    rows: trend(data, tz, range, 'day', pid).map((p) => [dateOnly(p.key), p.pomodoros, Math.round(p.min * 10) / 10, p.tasks, interruptedPerDay.get(p.key) ?? 0, r1(cum.get(p.key) ?? 0)]),
  }

  const projects: Sheet = {
    name: 'Projects',
    columns: [
      { header: 'Project', width: 26 }, { header: 'Pomodoros', width: 11, fmt: 'int' }, { header: 'Focus minutes', width: 14, fmt: 'minutes' },
      { header: 'Share of focus time', width: 18, fmt: 'percent' }, { header: 'Tasks completed', width: 16, fmt: 'int' },
    ],
    rows: distribution(data, tz, range, 'project', pid).map((s) => {
      const t = projT.find((x) => x.id === s.id)
      return [nameOf(s.id), s.pomodoros, r1(s.min), t?.share ?? 0, t?.tasksDone ?? 0]
    }),
  }

  const stacked = trendByProject(data, tz, range, autoBucket(range), pid)
  const byProject: Sheet = {
    name: 'Trend by project',
    columns: [{ header: `Per ${autoBucket(range)}`, width: 14 }, ...stacked.series.map((s) => ({ header: s.name, width: 16, fmt: 'minutes' as const })), { header: 'Total', width: 12, fmt: 'minutes' as const }],
    rows: stacked.points.map((p) => [p.key, ...stacked.series.map((s) => r1(p.parts[s.id] ?? 0)), r1(p.total)]),
  }

  const weekdaySheet: Sheet = {
    name: 'Weekday',
    columns: [
      { header: 'Weekday', width: 14 }, { header: 'Days in range', width: 14, fmt: 'int' }, { header: 'Sessions', width: 10, fmt: 'int' },
      { header: 'Focus minutes', width: 14, fmt: 'minutes' }, { header: 'Average minutes per day', width: 22, fmt: 'minutes' },
    ],
    rows: weekday.days.map((w, i) => [WEEKDAYS[i], w.occurrences, w.sessions, r1(w.minutes), r1(w.avgMinutes)]),
  }

  const punch = punchCard(data, tz, range, pid)
  const punchSheet: Sheet = {
    name: 'Punch card',
    columns: [{ header: 'Weekday \\ hour', width: 16 }, ...Array.from({ length: 24 }, (_, h) => ({ header: String(h).padStart(2, '0'), width: 6, fmt: 'minutes' as const }))],
    rows: punch.grid.map((row, i) => [WEEKDAYS[i], ...row.map(r1)]),
  }

  const hist = lengthHistogram(data, tz, range, pid)
  const histTotal = hist.reduce((a, b) => a + b.count, 0)
  const lengths: Sheet = {
    name: 'Session lengths',
    columns: [{ header: 'Length', width: 12 }, { header: 'Sessions', width: 10, fmt: 'int' }, { header: 'Share', width: 10, fmt: 'percent' }],
    rows: hist.map((b) => [b.label, b.count, histTotal ? b.count / histTotal : 0]),
  }

  const topSheet: Sheet = {
    name: 'Top tasks',
    columns: [
      { header: 'Task', width: 36 }, { header: 'Project', width: 18 }, { header: 'Focus minutes', width: 14, fmt: 'minutes' }, { header: 'Sessions', width: 10, fmt: 'int' },
      { header: 'Estimated pomodoros', width: 19, fmt: 'int' }, { header: 'Pomodoros so far (all time)', width: 25, fmt: 'int' }, { header: 'Completed', width: 10 },
    ],
    rows: topTasks(data, tz, range, pid, 1000).map((t) => [t.title, t.project, r1(t.minutes), t.sessions, t.estimate, t.actual, t.completed ? 'Yes' : 'No']),
  }

  const done = new Map<string, number>()
  for (const x of sessionsIn(data, tz, range, pid)) if (x.taskId) done.set(x.taskId, (done.get(x.taskId) ?? 0) + 1)
  const tasks: Sheet = {
    name: 'Tasks',
    columns: [
      { header: 'Task', width: 36 }, { header: 'Project', width: 18 }, { header: 'Priority', width: 10 }, { header: 'Due date', width: 12, fmt: 'date' },
      { header: 'Estimated pomodoros', width: 19, fmt: 'int' }, { header: 'Pomodoros in range', width: 18, fmt: 'int' },
      { header: 'Completed', width: 10 }, { header: 'Completed at', width: 18, fmt: 'datetime' }, { header: 'Created', width: 18, fmt: 'datetime' },
      { header: 'Sub-tasks done', width: 14, fmt: 'int' }, { header: 'Sub-tasks total', width: 14, fmt: 'int' }, { header: 'Notes', width: 50 },
    ],
    rows: data.tasks
      .filter((t) => !t.deleted && (!pid || (t.projectId ?? 'inbox') === pid))
      .map((t) => [
        t.title, nameOf(t.projectId ?? 'inbox'), PRIORITY[t.priority ?? 0], t.dueDate ? dateOnly(t.dueDate) : null,
        t.estimate, done.get(t.id) ?? 0, t.completed ? 'Yes' : 'No',
        t.completedAt ? wallClock(t.completedAt, tz) : null, wallClock(t.createdAt, tz),
        progress(t.subtasks).done, progress(t.subtasks).total, t.notes ?? '',
      ]),
  }

  const titleOf = (id: string | null) => (id ? taskById.get(id)?.title ?? '(deleted task)' : '')
  const sessions: Sheet = {
    name: 'Sessions',
    columns: [
      { header: 'Start', width: 18, fmt: 'datetime' }, { header: 'Date', width: 12, fmt: 'date' }, { header: 'Task', width: 36 },
      { header: 'Project', width: 18 }, { header: 'Minutes', width: 10, fmt: 'minutes' }, { header: 'Status', width: 12 },
    ],
    rows: [...all].sort((a, b) => a.startedAt - b.startedAt).map((x) => [
      wallClock(x.startedAt, tz), dateOnly(dayKey(x.startedAt, tz)), titleOf(x.taskId), nameOf(projOfTask(x.taskId)),
      Math.round((x.durationMs / 60_000) * 10) / 10, (x.status ?? 'completed') === 'completed' ? 'Completed' : 'Interrupted',
    ]),
  }

  return [summary, notes, daily, projects, byProject, weekdaySheet, punchSheet, lengths, topSheet, tasks, sessions]
}

export const exportFileName = (r: DayRange, ext: string) => `focus-todo_${r.from}_${r.to}.${ext}`
export { addDays, minuteOfDay }
