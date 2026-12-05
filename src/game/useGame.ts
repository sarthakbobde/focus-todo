import { useMemo } from 'react'
import type { Data } from '../reports/compute'
import { useStore } from '../store'
import { dayKey } from '../time'
import { computeAchievements } from './achievements'
import { forestByDay, forestStats } from './forest'
import { streakStats } from './streak'
import { computeXp, levelForXp, levelInfo } from './xp'

type State = ReturnType<typeof useStore.getState>

// Everything the game shows, derived from the same sessions and tasks the rest of the app uses.
export function gameFor(s: Pick<State, 'sessions' | 'tasks' | 'projects' | 'goals' | 'settings'>, now = Date.now()) {
  const data: Data = { sessions: s.sessions, tasks: s.tasks, projects: s.projects }
  const goal = s.goals.find((g) => g.id === 'daily' && !g.deleted)
  const tz = s.settings.timeZone
  const today = dayKey(now, tz)
  const xp = computeXp(data, tz, goal, today)
  return {
    xp, level: levelInfo(xp.total),
    streak: streakStats(data, tz, today, goal),
    achievements: computeAchievements(data, tz, goal, today),
    forest: forestByDay(data, tz, today, 30), forestStats: forestStats(data), today,
  }
}

export function useGame() {
  const sessions = useStore((s) => s.sessions), tasks = useStore((s) => s.tasks), projects = useStore((s) => s.projects)
  const goals = useStore((s) => s.goals), settings = useStore((s) => s.settings)
  const today = dayKey(Date.now(), settings.timeZone)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `today` makes the memo roll over at midnight
  return useMemo(() => gameFor({ sessions, tasks, projects, goals, settings }), [sessions, tasks, projects, goals, settings, today])
}

// Light snapshot used to detect "just levelled up / just unlocked" right after a local event.
export function snapshot(s: State) {
  const g = gameFor(s)
  return { xp: g.xp.total, level: levelForXp(g.xp.total), earned: new Set(g.achievements.filter((a) => a.earned).map((a) => a.id)) }
}
