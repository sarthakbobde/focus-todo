// The hero. Stats are derived from your history (so they are retroactive and never conflict between devices);
// gear only adds to them. Nothing here is stored.
import type { Session } from '../types'
import { GOLD, STATS } from './balance'
import { CATALOG, itemFor, type Bonus, type Category } from './unlocks'
import type { XpBreakdown } from './xp'
import { relicsFound } from './journey'

export interface Stats { strength: number; focus: number; resolve: number }
export const GEAR_SLOTS = ['weapon', 'shield', 'armor', 'costume'] as const

/** Gold earned so far: plain focus minutes, finished tasks, goal days, quests, treasure chests, and the loot from battles you won. */
export const goldEarned = (xp: Pick<XpBreakdown, 'focusMinutes' | 'tasksDone' | 'goalDays'> & { questGold?: number; weeklyGold?: number; chestGold?: number; journeyGold?: number }, battleLoot = 0) =>
  Math.floor(xp.focusMinutes * GOLD.perMinute + xp.tasksDone * GOLD.taskDone + xp.goalDays * GOLD.goalDay) + (xp.questGold ?? 0) + (xp.weeklyGold ?? 0) + (xp.chestGold ?? 0) + (xp.journeyGold ?? 0) + battleLoot

const completed = (s: Session) => !s.deleted && (s.status ?? 'completed') === 'completed'

export function baseStats(sessions: Session[], xp: Pick<XpBreakdown, 'focusMinutes'>, longestStreak: number): Stats {
  const longSessions = sessions.filter((s) => completed(s) && s.durationMs >= STATS.longSessionMin * 60_000).length
  return {
    strength: 1 + Math.floor(xp.focusMinutes / STATS.strengthPerMinutes),
    focus: 1 + longSessions * STATS.focusPerLongSession,
    resolve: 1 + longestStreak * STATS.resolvePerStreakDay,
  }
}

export function gearBonus(equipped: Record<Category, string>): Stats {
  const sum: Stats = { strength: 0, focus: 0, resolve: 0 }
  for (const slot of GEAR_SLOTS) {
    const b: Bonus = itemFor(slot, equipped[slot])?.bonus ?? {}
    sum.strength += b.strength ?? 0; sum.focus += b.focus ?? 0; sum.resolve += b.resolve ?? 0
  }
  return sum
}

export function heroStats(sessions: Session[], xp: Pick<XpBreakdown, 'focusMinutes'>, longestStreak: number, equipped: Record<Category, string>) {
  const base = baseStats(sessions, xp, longestStreak), gear = gearBonus(equipped), relics = relicsFound(xp.focusMinutes).bonus
  const bonus = { strength: gear.strength + relics.strength, focus: gear.focus + relics.focus, resolve: gear.resolve + relics.resolve }
  return { base, bonus, gear, relics, total: { strength: base.strength + bonus.strength, focus: base.focus + bonus.focus, resolve: base.resolve + bonus.resolve } }
}
export const slotItem = (slot: Category, key: string) => CATALOG.find((i) => i.category === slot && i.key === key)
