import { treeSetAt, treeSetSince } from './trees'
import { useMemo } from 'react'
import type { Data } from '../reports/compute'
import { useStore } from '../store'
import { dayKey } from '../time'
import { computeAchievements } from './achievements'
import { battleReport } from './battle'
import { forestByDay, forestStats } from './forest'
import { streakStats } from './streak'
import { companions, stableOf } from './pets'
import { goldEarned, heroStats } from './hero'
import { critterGold } from './trainers'
import { equippedKeys, spendableGold, spendableXp, spentGold } from './unlocks'
import { levelForXp, levelInfo } from './xp'
import { computeProgress } from './quests'
import { chestReport } from './chest'

type State = ReturnType<typeof useStore.getState>

// Everything the game shows, derived from the same sessions and tasks the rest of the app uses.
export function gameFor(s: Pick<State, 'sessions' | 'tasks' | 'projects' | 'goals' | 'settings' | 'unlocks'>, now = Date.now()) {
  const data: Data = { sessions: s.sessions, tasks: s.tasks, projects: s.projects }
  const goal = s.goals.find((g) => g.id === 'daily' && !g.deleted)
  const tz = s.settings.timeZone
  const today = dayKey(now, tz)
  const { report: quests, ...xp } = computeProgress(data, tz, goal, today)
  const equipped = equippedKeys(s.settings, s.unlocks)
  const streak = streakStats(data, tz, today, goal)
  const battle = battleReport(data, tz, goal, s.unlocks, today)
  const gold = goldEarned(xp, battle.loot + critterGold(s.unlocks))
  const stable = stableOf(s.sessions, s.unlocks, tz)
  return {
    xp, level: levelInfo(xp.total),
    spendable: spendableXp(xp.total, s.unlocks), // what you can still spend; the LEVEL uses total XP and never drops
    gold: { earned: gold, spent: spentGold(s.unlocks), spendable: spendableGold(gold, s.unlocks) },
    chest: chestReport(s.sessions, tz, today),
    battle, stable, quests, companions: companions(stable, s.settings.pet, s.settings.mount),
    hero: heroStats(s.sessions, xp, streak.longest, equipped),
    streak,
    achievements: computeAchievements(data, tz, goal, today),
    forest: forestByDay(data, tz, today, 30, (x) => treeSetAt(equipped.trees, s.settings.treeSetLog, x.startedAt, treeSetSince(equipped.trees, s.unlocks))), forestStats: forestStats(data), today, equipped,
  }
}

export function useGame() {
  const sessions = useStore((s) => s.sessions), tasks = useStore((s) => s.tasks), projects = useStore((s) => s.projects)
  const goals = useStore((s) => s.goals), settings = useStore((s) => s.settings), unlocks = useStore((s) => s.unlocks)
  const today = dayKey(Date.now(), settings.timeZone)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `today` makes the memo roll over at midnight
  return useMemo(() => gameFor({ sessions, tasks, projects, goals, settings, unlocks }), [sessions, tasks, projects, goals, settings, unlocks, today])
}

// Light snapshot used to detect "just levelled up / just unlocked" right after a local event.
export function snapshot(s: State) {
  const g = gameFor(s)
  return { xp: g.xp.total, level: levelForXp(g.xp.total), defeated: g.battle.today.defeated, damage: g.battle.today.damage, enemy: g.battle.today.enemy.name, drops: new Map(g.stable.drops.map((d) => [d.id, d])), quests: new Set(g.quests.today.filter((q) => q.done).map((q) => q.def.id)), weekDone: g.quests.week.done, earned: new Set(g.achievements.filter((a) => a.earned).map((a) => a.id)) }
}
