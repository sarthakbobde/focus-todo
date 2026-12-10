// Personal records and the weekly recap. Like the rest of the game, derived from sessions and tasks only.
import { sessionDay, weekStart, type Data } from '../reports/compute'
import { addDays, dayKey } from '../time'
import type { Goal, Session } from '../types'
import { treeFor, type TreeKind } from './forest'
import { streakStats } from './streak'
import { XP, analyzeSessions } from './xp'
import { rewardedTasks } from './taskSeries'

const MIN = 60_000
const done = (s: Session) => !s.deleted && (s.status ?? 'completed') === 'completed'

export interface Records {
  bestDay: { day: string; minutes: number; sessions: number } | null
  mostSessions: { day: string; sessions: number } | null
  longestSession: { day: string; minutes: number } | null
  bestWeek: { from: string; minutes: number; sessions: number } | null
  longestStreak: number
  bestCombo: number
  totalMinutes: number
  totalSessions: number
  tasksDone: number
  activeDays: number
}

export function personalRecords(data: Data, tz: string, goal: Goal | undefined, today: string): Records {
  const days = new Map<string, { minutes: number; sessions: number }>()
  const weeks = new Map<string, { minutes: number; sessions: number }>()
  let longest: { day: string; minutes: number } | null = null
  let totalMinutes = 0, totalSessions = 0

  for (const s of data.sessions) {
    if (!done(s)) continue
    const day = sessionDay(s, tz), minutes = s.durationMs / MIN
    const d = days.get(day) ?? { minutes: 0, sessions: 0 }; d.minutes += minutes; d.sessions++; days.set(day, d)
    const wk = weekStart(day), w = weeks.get(wk) ?? { minutes: 0, sessions: 0 }; w.minutes += minutes; w.sessions++; weeks.set(wk, w)
    if (!longest || minutes > longest.minutes) longest = { day, minutes }
    totalMinutes += minutes; totalSessions++
  }

  // On ties the earlier date keeps the record (a record is "set" the first time it is reached).
  const best = <T extends { minutes?: number; sessions?: number }>(m: Map<string, T>, by: 'minutes' | 'sessions') => {
    let out: [string, T] | null = null
    for (const e of [...m.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) if (!out || (e[1][by] ?? 0) > (out[1][by] ?? 0)) out = e
    return out
  }
  const bd = best(days, 'minutes'), ms = best(days, 'sessions'), bw = best(weeks, 'minutes')

  return {
    bestDay: bd && { day: bd[0], minutes: Math.round(bd[1].minutes), sessions: bd[1].sessions },
    mostSessions: ms && { day: ms[0], sessions: ms[1].sessions },
    longestSession: longest && { day: longest.day, minutes: Math.round(longest.minutes) },
    bestWeek: bw && { from: bw[0], minutes: Math.round(bw[1].minutes), sessions: bw[1].sessions },
    longestStreak: streakStats(data, tz, today, goal).longest,
    bestCombo: analyzeSessions(data.sessions).longestChain,
    totalMinutes: Math.round(totalMinutes), totalSessions,
    tasksDone: rewardedTasks(data.tasks, tz).length,
    activeDays: days.size,
  }
}

// ---------------------------------------------------------------------------------------------------------------------
export interface Recap {
  from: string; to: string // Monday..Sunday
  days: { day: string; minutes: number; sessions: number; future: boolean }[]
  minutes: number; sessions: number; interrupted: number; tasksDone: number; xp: number
  bestDay: { day: string; minutes: number } | null
  prevMinutes: number
  deltaPct: number | null // vs the previous week; null when there is nothing to compare with
  topProject: { name: string; minutes: number } | null
  trees: { grown: number; withered: number; kinds: TreeKind[] } // `kinds` = the trees to draw, oldest first
  streak: number // current streak at the end of the week (or today, for the current week)
  headline: string
}

export const fmtMinutes = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h ${Math.round(m % 60)}m` : `${Math.round(m)}m`)

/** weeksAgo = 0 is the current (Monday to Sunday) week so far; 1 is last week, and so on. */
export function weeklyRecap(data: Data, tz: string, goal: Goal | undefined, today: string, weeksAgo = 0): Recap {
  const from = weekStart(addDays(today, -7 * weeksAgo)), to = addDays(from, 6)
  const inWeek = (k: string) => k >= from && k <= to
  const prevFrom = addDays(from, -7), prevTo = addDays(from, -1)

  const perDay = new Map<string, { minutes: number; sessions: number }>()
  let minutes = 0, sessions = 0, interrupted = 0, prevMinutes = 0
  const byProject = new Map<string, number>()
  const taskProject = new Map(data.tasks.map((t) => [t.id, t.projectId ?? 'inbox']))
  const trees: TreeKind[] = []
  let grown = 0, withered = 0

  for (const s of data.sessions.slice().sort((a, b) => a.startedAt - b.startedAt)) {
    if (s.deleted) continue
    const day = sessionDay(s, tz)
    if (day >= prevFrom && day <= prevTo && done(s)) prevMinutes += s.durationMs / MIN
    if (!inWeek(day)) continue
    if (!done(s)) { interrupted++; withered++; trees.push('withered'); continue }
    const m = s.durationMs / MIN
    minutes += m; sessions++; grown++; trees.push(treeFor(s).kind)
    const d = perDay.get(day) ?? { minutes: 0, sessions: 0 }; d.minutes += m; d.sessions++; perDay.set(day, d)
    const pid = (s.taskId && taskProject.get(s.taskId)) || 'inbox'
    byProject.set(pid, (byProject.get(pid) ?? 0) + m)
  }

  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const day = addDays(from, i), v = perDay.get(day)
    return { day, minutes: v?.minutes ?? 0, sessions: v?.sessions ?? 0, future: day > today }
  })

  const tasksDone = rewardedTasks(data.tasks, tz).filter((t) => t.completedAt != null && inWeek(dayKey(t.completedAt, tz))).length
  // XP earned this week, by the same rules as the total (combos need the whole history to be right).
  let xp = analyzeSessions(data.sessions).rows.filter((r) => inWeek(sessionDay(r.session, tz))).reduce((a, r) => a + r.xp, 0) + tasksDone * XP.taskDone
  if (goal && !goal.deleted && goal.target > 0) {
    for (const d of weekDays) if ((goal.metric === 'minutes' ? d.minutes : d.sessions) >= goal.target) xp += XP.goalDay
  }

  let best: { day: string; minutes: number } | null = null
  for (const d of weekDays) if (d.minutes > 0 && (!best || d.minutes > best.minutes)) best = { day: d.day, minutes: Math.round(d.minutes) }
  const top = [...byProject.entries()].sort((a, b) => b[1] - a[1])[0]
  const names = new Map(data.projects.map((p) => [p.id, p.name]))
  const deltaPct = prevMinutes > 0 ? ((minutes - prevMinutes) / prevMinutes) * 100 : null

  const recap: Recap = {
    from, to, days: weekDays, minutes, sessions, interrupted, tasksDone, xp: Math.round(xp), bestDay: best, prevMinutes, deltaPct,
    topProject: top ? { name: names.get(top[0]) ?? (top[0] === 'inbox' ? 'Inbox' : 'Deleted project'), minutes: Math.round(top[1]) } : null,
    trees: { grown, withered, kinds: trees },
    streak: streakStats(data, tz, to < today ? to : today, goal).current,
    headline: '',
  }
  recap.headline = headlineFor(recap, weeksAgo)
  return recap
}

export function headlineFor(r: Pick<Recap, 'minutes' | 'sessions' | 'deltaPct'>, weeksAgo: number): string {
  if (r.sessions === 0) return weeksAgo === 0 ? 'A quiet week so far. Your forest is waiting.' : 'A quiet week. Your forest was resting.'
  const base = `${fmtMinutes(r.minutes)} focused across ${r.sessions} session${r.sessions === 1 ? '' : 's'}`
  if (r.deltaPct === null) return base
  const p = Math.round(Math.abs(r.deltaPct))
  return p === 0 ? `${base}, the same as the week before` : `${base}, ${r.deltaPct > 0 ? 'up' : 'down'} ${p}% on the week before`
}
