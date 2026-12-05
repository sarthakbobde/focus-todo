// Streaks with a weekly "freeze". A day counts when it reaches the daily goal (or has any focus when no goal is set).
// One missed day per week is forgiven automatically, so a single bad day does not erase weeks of work.
// Derived from the data on every call: no state to store, sync or corrupt.
import { dailyValues, weekStart, type Data } from '../reports/compute'
import { addDays } from '../time'
import type { Goal } from '../types'

export interface StreakStats {
  current: number
  longest: number
  frozenDays: string[] // days that were forgiven
  freezeAvailable: boolean // is this week's freeze still unused?
  todayDone: boolean // already counted today (otherwise today is still "pending")
}

export function streakStats(data: Data, tz: string, today: string, goal?: Goal, projectId?: string, longestByDay?: Map<string, number>): StreakStats {
  const metric = goal?.metric ?? 'pomodoros'
  const target = goal && goal.target > 0 && !goal.deleted ? goal.target : 1
  const vals = dailyValues(data, tz, metric, { from: '0000-01-01', to: today }, projectId)
  const ok = (k: string) => (vals.get(k) ?? 0) >= target

  const qualifying = [...vals.keys()].filter(ok).sort()
  const frozen: string[] = []
  const usedWeeks = new Set<string>()
  let current = 0, longest = 0, prevFrozen = false

  if (qualifying.length) {
    for (let d = qualifying[0]; d <= today; d = addDays(d, 1)) {
      if (ok(d)) { current++; prevFrozen = false }
      else if (d === today) { /* today is still in progress: it neither extends nor breaks the streak */ }
      else if (current > 0 && !usedWeeks.has(weekStart(d)) && !prevFrozen) {
        usedWeeks.add(weekStart(d)); frozen.push(d); prevFrozen = true // forgiven: kept alive but not counted
      } else { current = 0; prevFrozen = false } // a second miss in a week, or two forgiven days in a row
      longest = Math.max(longest, current)
      longestByDay?.set(d, longest) // what your longest streak was at the end of that day
    }
  }
  return { current, longest, frozenDays: frozen, freezeAvailable: !usedWeeks.has(weekStart(today)), todayDone: ok(today) }
}
