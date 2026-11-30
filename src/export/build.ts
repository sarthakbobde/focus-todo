// Turns report data into plain sheet definitions. No exceljs here, so it is cheap to unit test and
// shared by the xlsx and CSV writers.
import {
  daysBetween, distribution, kpi, minuteOfDay, sessionsIn, streaks, trend,
  type Data, type DayRange,
} from '../reports/compute'
import { addDays, dayKey } from '../time'
import type { Goal } from '../types'

export type Cell = string | number | Date | null
export interface Column { header: string; width: number; fmt?: 'date' | 'datetime' | 'minutes' | 'int' }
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
    ],
  }

  const all = sessionsIn(data, tz, range, pid, true)
  const interruptedPerDay = new Map<string, number>()
  for (const x of all) if ((x.status ?? 'completed') === 'abandoned') {
    const d = dayKey(x.startedAt, tz); interruptedPerDay.set(d, (interruptedPerDay.get(d) ?? 0) + 1)
  }
  const daily: Sheet = {
    name: 'Daily',
    columns: [
      { header: 'Date', width: 13, fmt: 'date' }, { header: 'Pomodoros', width: 11, fmt: 'int' }, { header: 'Focus minutes', width: 14, fmt: 'minutes' },
      { header: 'Tasks completed', width: 16, fmt: 'int' }, { header: 'Interrupted', width: 12, fmt: 'int' },
    ],
    rows: trend(data, tz, range, 'day', pid).map((p) => [dateOnly(p.key), p.pomodoros, Math.round(p.min * 10) / 10, p.tasks, interruptedPerDay.get(p.key) ?? 0]),
  }

  const projects: Sheet = {
    name: 'Projects',
    columns: [{ header: 'Project', width: 26 }, { header: 'Pomodoros', width: 11, fmt: 'int' }, { header: 'Focus minutes', width: 14, fmt: 'minutes' }],
    rows: distribution(data, tz, range, 'project', pid).map((s) => [nameOf(s.id), s.pomodoros, Math.round(s.min * 10) / 10]),
  }

  const done = new Map<string, number>()
  for (const x of sessionsIn(data, tz, range, pid)) if (x.taskId) done.set(x.taskId, (done.get(x.taskId) ?? 0) + 1)
  const tasks: Sheet = {
    name: 'Tasks',
    columns: [
      { header: 'Task', width: 36 }, { header: 'Project', width: 18 }, { header: 'Priority', width: 10 }, { header: 'Due date', width: 12, fmt: 'date' },
      { header: 'Estimated pomodoros', width: 19, fmt: 'int' }, { header: 'Pomodoros in range', width: 18, fmt: 'int' },
      { header: 'Completed', width: 10 }, { header: 'Completed at', width: 18, fmt: 'datetime' }, { header: 'Created', width: 18, fmt: 'datetime' },
    ],
    rows: data.tasks
      .filter((t) => !t.deleted && (!pid || (t.projectId ?? 'inbox') === pid))
      .map((t) => [
        t.title, nameOf(t.projectId ?? 'inbox'), PRIORITY[t.priority ?? 0], t.dueDate ? dateOnly(t.dueDate) : null,
        t.estimate, done.get(t.id) ?? 0, t.completed ? 'Yes' : 'No',
        t.completedAt ? wallClock(t.completedAt, tz) : null, wallClock(t.createdAt, tz),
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

  return [summary, daily, projects, tasks, sessions]
}

export const exportFileName = (r: DayRange, ext: string) => `focus-todo_${r.from}_${r.to}.${ext}`
export { addDays, minuteOfDay }
