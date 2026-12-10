// Achievements are computed, never stored: each is a pure function of your history, so they apply retroactively
// and cannot go out of sync between devices.
import { dailyValues, minuteOfDay, sessionDay, type Data } from '../reports/compute'
import { addDays } from '../time'
import type { Goal } from '../types'
import { analyzeSessions, levelForXp } from './xp'
import { computeProgress } from './quests'
import { rewardedTasks } from './taskSeries'
import { streakStats } from './streak'

export interface Achievement { id: string; emoji: string; title: string; description: string; target: number; value: number; earned: boolean }

interface Features {
  sessions: number; minutes: number; tasksDone: number; longestChain: number; longestRun: number
  early: number; night: number; streak: number; goalDays: number; goodEstimates: number
  weekend: number; comebacks: number; level: number
  questsDone: number; perfectDays: number; weeklyDone: number; seasonBadges: number
}

export function features(data: Data, tz: string, goal: Goal | undefined, today: string): Features {
  const { rows, longestChain, longestRun } = analyzeSessions(data.sessions)
  const days = new Set<string>()
  let minutes = 0, early = 0, night = 0
  for (const { session: s } of rows) {
    minutes += s.durationMs / 60_000
    days.add(sessionDay(s, tz))
    const m = minuteOfDay(s.startedAt, tz)
    if (m < 7 * 60) early++
    if (m >= 22 * 60) night++
  }
  const sortedDays = [...days].sort()
  let comebacks = 0
  for (let i = 1; i < sortedDays.length; i++) if (daysApart(sortedDays[i - 1], sortedDays[i]) >= 7) comebacks++ // came back after a week away
  let weekend = 0
  for (const d of sortedDays) if (new Date(`${d}T00:00:00Z`).getUTCDay() === 6 && days.has(addDays(d, 1))) weekend++ // Saturday AND Sunday

  const actual = new Map<string, number>()
  for (const { session: s } of rows) if (s.taskId) actual.set(s.taskId, (actual.get(s.taskId) ?? 0) + 1)
  const done = rewardedTasks(data.tasks, tz)
  const goodEstimates = done.filter((t) => t.estimate > 0 && actual.has(t.id) && Math.abs((actual.get(t.id) ?? 0) - t.estimate) <= 1).length

  let goalDays = 0
  if (goal && !goal.deleted && goal.target > 0) for (const v of dailyValues(data, tz, goal.metric, { from: '0000-01-01', to: today }).values()) if (v >= goal.target) goalDays++

  return {
    sessions: rows.length, minutes, tasksDone: done.length, longestChain, longestRun, early, night, weekend, comebacks, goodEstimates, goalDays,
    streak: streakStats(data, tz, today, goal).longest,
    ...(() => { const p = computeProgress(data, tz, goal, today); return { level: levelForXp(p.total), questsDone: p.questsDone, perfectDays: p.perfectDays, weeklyDone: p.weeklyDone, seasonBadges: p.report.badges.length } })(),
  }
}
const daysApart = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000)

type Def = { id: string; emoji: string; title: string; description: string; target: number; value: (f: Features) => number }
export const DEFINITIONS: Def[] = [
  { id: 'first', emoji: '🌱', title: 'First Seed', description: 'Finish your first focus session', target: 1, value: (f) => f.sessions },
  { id: 'sessions10', emoji: '🌿', title: 'Getting Rooted', description: 'Finish 10 focus sessions', target: 10, value: (f) => f.sessions },
  { id: 'sessions100', emoji: '🌳', title: 'Woodland', description: 'Finish 100 focus sessions', target: 100, value: (f) => f.sessions },
  { id: 'sessions500', emoji: '🏞️', title: 'Old Growth', description: 'Finish 500 focus sessions', target: 500, value: (f) => f.sessions },
  { id: 'hours10', emoji: '⏱️', title: 'Ten Hours In', description: 'Focus for 10 hours in total', target: 600, value: (f) => f.minutes },
  { id: 'hours100', emoji: '⌛', title: 'Century of Focus', description: 'Focus for 100 hours in total', target: 6000, value: (f) => f.minutes },
  { id: 'streak3', emoji: '🔥', title: 'On a Roll', description: 'Keep a 3-day streak', target: 3, value: (f) => f.streak },
  { id: 'streak7', emoji: '🔥', title: 'Week Warrior', description: 'Keep a 7-day streak', target: 7, value: (f) => f.streak },
  { id: 'streak30', emoji: '🌋', title: 'Unstoppable', description: 'Keep a 30-day streak', target: 30, value: (f) => f.streak },
  { id: 'early', emoji: '🌅', title: 'Early Bird', description: 'Start a session before 7 am', target: 1, value: (f) => f.early },
  { id: 'night', emoji: '🦉', title: 'Night Owl', description: 'Start a session at or after 10 pm', target: 1, value: (f) => f.night },
  { id: 'marathon', emoji: '🏃', title: 'Marathon', description: 'Finish 4 sessions back to back', target: 4, value: (f) => f.longestChain },
  { id: 'unbroken', emoji: '💎', title: 'Unbroken', description: '10 sessions in a row without giving up', target: 10, value: (f) => f.longestRun },
  { id: 'tasks10', emoji: '✅', title: 'Task Tamer', description: 'Complete 10 tasks', target: 10, value: (f) => f.tasksDone },
  { id: 'tasks100', emoji: '🗡️', title: 'Task Slayer', description: 'Complete 100 tasks', target: 100, value: (f) => f.tasksDone },
  { id: 'estimator', emoji: '🎯', title: 'Good Estimator', description: 'Finish 10 tasks within one pomodoro of your estimate', target: 10, value: (f) => f.goodEstimates },
  { id: 'goal7', emoji: '🏅', title: 'Goal Getter', description: 'Hit your daily goal on 7 days', target: 7, value: (f) => f.goalDays },
  { id: 'weekend', emoji: '🛠️', title: 'Weekend Warrior', description: 'Focus on both Saturday and Sunday', target: 1, value: (f) => f.weekend },
  { id: 'comeback', emoji: '👋', title: 'Welcome Back', description: 'Back after a break. Welcome!', target: 1, value: (f) => f.comebacks },
  { id: 'quests10', emoji: '📜', title: 'Quest Taker', description: 'Complete 10 daily quests', target: 10, value: (f) => f.questsDone },
  { id: 'quests100', emoji: '🗺️', title: 'Adventurer', description: 'Complete 100 daily quests', target: 100, value: (f) => f.questsDone },
  { id: 'perfect5', emoji: '🌟', title: 'Perfect Days', description: 'Finish all three quests on 5 days', target: 5, value: (f) => f.perfectDays },
  { id: 'weekly1', emoji: '🏆', title: 'Challenger', description: 'Win a weekly challenge', target: 1, value: (f) => f.weeklyDone },
  { id: 'weekly5', emoji: '🥇', title: 'Challenge Streak', description: 'Win 5 weekly challenges', target: 5, value: (f) => f.weeklyDone },
  { id: 'season1', emoji: '🍂', title: 'Season Badge', description: 'Earn a season badge (6 weekly wins in one season)', target: 1, value: (f) => f.seasonBadges },
  { id: 'level5', emoji: '⭐', title: 'Level 5', description: 'Reach level 5', target: 5, value: (f) => f.level },
  { id: 'level10', emoji: '🌟', title: 'Level 10', description: 'Reach level 10', target: 10, value: (f) => f.level },
]

export function computeAchievements(data: Data, tz: string, goal: Goal | undefined, today: string): Achievement[] {
  const f = features(data, tz, goal, today)
  return DEFINITIONS.map(({ value, ...d }) => { const v = value(f); return { ...d, value: v, earned: v >= d.target } })
}

/** Achievements you cannot aim at: they only happen by themselves (coming back needs you to be away), so they are never suggested. */
const NOT_A_GOAL = new Set(['comeback'])
/** Shown only once earned: a progress bar toward "returning after a week away" would read like a prediction that you will quit. */
export const HIDDEN_UNTIL_EARNED = new Set(['comeback'])

/** The achievement worth suggesting next: the one you are furthest along (by percent), so 7/10 beats 0/1.
 *  With no progress anywhere it falls back to the least effort left (minute-based ones counted in hours). */
export function nextGoal<T extends { id: string; value: number; target: number; earned: boolean }>(list: readonly T[]): T | undefined {
  const open = list.filter((a) => !a.earned && !NOT_A_GOAL.has(a.id))
  const effort = (a: T) => (a.target - a.value) / (a.id.startsWith('hours') ? 60 : 1)
  const started = open.filter((a) => a.value > (a.id.startsWith('level') ? 1 : 0)) // every hero starts at level 1: that is not progress
  const pool = started.length ? started : open
  return [...pool].sort((a, b) => (started.length ? b.value / b.target - a.value / a.target : 0) || effort(a) - effort(b) || a.target - b.target)[0]
}
