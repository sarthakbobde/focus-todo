// Daily quests, the weekly challenge and seasons. Like XP and battles this is DERIVED from your sessions and tasks, so it is retroactive,
// identical on every device, and nothing needs to be stored. Quests come from the date (same three for everyone on a given day).
import { minuteOfDay, sessionDay, type Data } from '../reports/compute'
import { addDays, dayKey, isoWeekKey, seasonOf, weekStart } from '../time'
import type { Goal } from '../types'
import { QUESTS, STATS } from './balance'
import { dayNumber } from './enemies'
import { chestReport } from './chest'
import { journeyGold, journeyXp } from './journey'
import { analyzeSessions, computeXp, type XpBreakdown } from './xp'
import { rewardedTasks } from './taskSeries'

export interface DayFacts { sessions: number; minutes: number; long: number; beforeNoon: number; before9: number; after18: number; maxChain: number; abandoned: number; tasksDone: number; projects: Set<string> }
const blank = (): DayFacts => ({ sessions: 0, minutes: 0, long: 0, beforeNoon: 0, before9: 0, after18: 0, maxChain: 0, abandoned: 0, tasksDone: 0, projects: new Set() })

/** What you did on each local day, in one pass over the history. */
export function dayFactsMap(data: Data, tz: string): Map<string, DayFacts> {
  const map = new Map<string, DayFacts>()
  const at = (d: string) => { let v = map.get(d); if (!v) map.set(d, (v = blank())); return v }
  const projectOf = new Map(data.tasks.map((t) => [t.id, t.projectId ?? 'inbox']))
  for (const { session: s, chain, minutes: min } of analyzeSessions(data.sessions).rows) {
    const f = at(sessionDay(s, tz)), m = minuteOfDay(s.startedAt, tz)
    f.sessions++; f.minutes += min; f.maxChain = Math.max(f.maxChain, chain)
    if (min >= STATS.longSessionMin) f.long++
    if (m < 12 * 60) f.beforeNoon++
    if (m < 9 * 60) f.before9++
    if (m >= 18 * 60) f.after18++
    f.projects.add(s.taskId ? projectOf.get(s.taskId) ?? 'inbox' : 'none')
  }
  for (const s of data.sessions) if (!s.deleted && (s.status ?? 'completed') === 'abandoned') at(sessionDay(s, tz)).abandoned++
  for (const t of rewardedTasks(data.tasks, tz)) if (t.completedAt) at(dayKey(t.completedAt, tz)).tasksDone++
  return map
}

export type Tier = 'easy' | 'medium' | 'hard'
export interface QuestDef { id: string; tier: Tier; emoji: string; title: string; target: number; value: (f: DayFacts) => number }
export const QUEST_DEFS: QuestDef[] = [
  { id: 'task1', tier: 'easy', emoji: '✅', title: 'Finish a task', target: 1, value: (f) => f.tasksDone },
  { id: 'early', tier: 'easy', emoji: '🌅', title: 'Start a session before 9:00', target: 1, value: (f) => f.before9 },
  { id: 'evening', tier: 'easy', emoji: '🌆', title: 'Do a session after 18:00', target: 1, value: (f) => f.after18 },
  { id: 'sessions2', tier: 'easy', emoji: '🍅', title: 'Finish 2 focus sessions', target: 2, value: (f) => f.sessions },
  { id: 'sessions3', tier: 'medium', emoji: '🍅', title: 'Finish 3 focus sessions', target: 3, value: (f) => f.sessions },
  { id: 'morning2', tier: 'medium', emoji: '☀️', title: 'Two sessions before noon', target: 2, value: (f) => f.beforeNoon },
  { id: 'tasks2', tier: 'medium', emoji: '📋', title: 'Complete 2 tasks', target: 2, value: (f) => f.tasksDone },
  { id: 'clean', tier: 'medium', emoji: '🛡️', title: '2 sessions with no interruptions', target: 2, value: (f) => (f.abandoned === 0 ? f.sessions : 0) },
  { id: 'projects2', tier: 'medium', emoji: '🗂️', title: 'Work on 2 different projects', target: 2, value: (f) => [...f.projects].filter((p) => p !== 'none').length },
  { id: 'long45', tier: 'medium', emoji: '🧘', title: 'One session of 45 minutes or more', target: 1, value: (f) => f.long },
  { id: 'sessions5', tier: 'hard', emoji: '🔥', title: 'Finish 5 focus sessions', target: 5, value: (f) => f.sessions },
  { id: 'minutes90', tier: 'hard', emoji: '⏱️', title: 'Focus for 90 minutes', target: 90, value: (f) => f.minutes },
  { id: 'combo3', tier: 'hard', emoji: '⚡', title: 'Chain 3 sessions in a row', target: 3, value: (f) => f.maxChain },
]
const TIERS: Tier[] = ['easy', 'medium', 'hard']

// A small integer hash, so neighbouring days do not pick neighbouring quests.
const hash = (n: number) => { let x = Math.imul(n + 1, 2654435761) >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; x ^= x >>> 13; return x >>> 0 }

/** The three quests of a day: one easy, one medium, one hard, picked from the date alone. */
export function questsForDay(day: string): QuestDef[] {
  const n = dayNumber(day)
  return TIERS.map((tier, i) => { const pool = QUEST_DEFS.filter((q) => q.tier === tier); return pool[hash(n * 3 + i) % pool.length] })
}
export interface QuestState { def: QuestDef; value: number; done: boolean; xp: number; gold: number }
export function questStates(day: string, facts: DayFacts | undefined): QuestState[] {
  const f = facts ?? blank()
  return questsForDay(day).map((def) => { const value = def.value(f); return { def, value, done: value >= def.target, ...QUESTS.reward[def.tier] } })
}

// ---- the weekly challenge ----------------------------------------------------------------------------------------------------
export interface WeekFacts { minutes: number; sessions: number; tasksDone: number; activeDays: number; long: number }
export interface WeeklyDef { id: string; emoji: string; title: string; target: number; unit: string; value: (w: WeekFacts) => number }
export const WEEKLY_DEFS: WeeklyDef[] = [
  { id: 'hours6', emoji: '⏳', title: 'Focus for 6 hours this week', target: 360, unit: 'min', value: (w) => w.minutes },
  { id: 'tasks10', emoji: '📋', title: 'Finish 10 tasks this week', target: 10, unit: 'tasks', value: (w) => w.tasksDone },
  { id: 'days5', emoji: '📆', title: 'Focus on 5 different days', target: 5, unit: 'days', value: (w) => w.activeDays },
  { id: 'sessions12', emoji: '🍅', title: 'Finish 12 focus sessions', target: 12, unit: 'sessions', value: (w) => w.sessions },
  { id: 'long3', emoji: '🧘', title: 'Three sessions of 45 minutes or more', target: 3, unit: 'sessions', value: (w) => w.long },
]
export const weeklyFor = (week: string): WeeklyDef => WEEKLY_DEFS[hash(Number(week.slice(0, 4)) * 60 + Number(week.slice(6))) % WEEKLY_DEFS.length]

export interface WeekResult { week: string; start: string; def: WeeklyDef; value: number; done: boolean; season: string }
function weekFactsOf(map: Map<string, DayFacts>, start: string): WeekFacts {
  const w: WeekFacts = { minutes: 0, sessions: 0, tasksDone: 0, activeDays: 0, long: 0 }
  for (let i = 0; i < 7; i++) {
    const f = map.get(addDays(start, i)); if (!f) continue
    w.minutes += f.minutes; w.sessions += f.sessions; w.tasksDone += f.tasksDone; w.long += f.long; if (f.sessions > 0) w.activeDays++
  }
  return w
}
export function weekResult(map: Map<string, DayFacts>, day: string): WeekResult {
  const start = weekStart(day), week = isoWeekKey(day), def = weeklyFor(week), value = def.value(weekFactsOf(map, start))
  return { week, start, def, value, done: value >= def.target, season: seasonOf(addDays(start, 3)).key }
}

// ---- everything together -------------------------------------------------------------------------------------------------------
export interface Progress extends XpBreakdown { questXp: number; questGold: number; questsDone: number; perfectDays: number; weeklyXp: number; weeklyGold: number; weeklyDone: number; chestGold: number; journeyGold: number; journeyXp: number }

export interface QuestReport {
  today: QuestState[]; todayDone: number
  week: WeekResult
  season: { key: string; label: string; weeksDone: number; target: number; earned: boolean }
  badges: { key: string; label: string; weeks: number }[] // seasons whose badge you earned, newest first
  totals: { questsDone: number; perfectDays: number; weeklyDone: number; xp: number; gold: number }
}

export function questReport(data: Data, tz: string, today: string, map = dayFactsMap(data, tz)): QuestReport {
  let questsDone = 0, perfectDays = 0, xp = 0, gold = 0
  for (const [day, f] of map) {
    if (day > today) continue
    const q = questStates(day, f), done = q.filter((x) => x.done)
    questsDone += done.length; xp += done.reduce((a, x) => a + x.xp, 0); gold += done.reduce((a, x) => a + x.gold, 0)
    if (done.length === q.length) { perfectDays++; xp += QUESTS.perfectDayXp }
  }
  const weeks = new Map<string, WeekResult>()
  for (const day of map.keys()) if (day <= today) { const w = weekResult(map, day); weeks.set(w.week, w) }
  const bySeason = new Map<string, number>()
  let weeklyDone = 0
  for (const w of weeks.values()) if (w.done) { weeklyDone++; bySeason.set(w.season, (bySeason.get(w.season) ?? 0) + 1) }
  xp += weeklyDone * QUESTS.weeklyReward.xp; gold += weeklyDone * QUESTS.weeklyReward.gold
  const cur = seasonOf(today), weeksDone = bySeason.get(cur.key) ?? 0
  const label = (key: string) => seasonOf(`${key.split('-')[1]}-${{ winter: '12', spring: '04', summer: '07', autumn: '10' }[key.split('-')[0] as 'winter']}-15`).label
  const badges = [...bySeason].filter(([, n]) => n >= QUESTS.seasonBadgeWeeks).map(([key, n]) => ({ key, label: label(key), weeks: n })).sort((a, b) => b.key.split('-')[1].localeCompare(a.key.split('-')[1]) || b.key.localeCompare(a.key))
  const todayStates = questStates(today, map.get(today))
  return {
    today: todayStates, todayDone: todayStates.filter((q) => q.done).length,
    week: weekResult(map, today), season: { key: cur.key, label: cur.label, weeksDone, target: QUESTS.seasonBadgeWeeks, earned: weeksDone >= QUESTS.seasonBadgeWeeks }, badges,
    totals: { questsDone, perfectDays, weeklyDone, xp, gold },
  }
}

/** XP and gold including quest and weekly-challenge rewards. (computeXp stays the plain minutes, tasks and goal days.) */
export function computeProgress(data: Data, tz: string, goal: Goal | undefined, today: string, map = dayFactsMap(data, tz)): Progress & { report: QuestReport } {
  const base = computeXp(data, tz, goal, today), report = questReport(data, tz, today, map)
  const weeklyXp = report.totals.weeklyDone * QUESTS.weeklyReward.xp, weeklyGold = report.totals.weeklyDone * QUESTS.weeklyReward.gold
  const questXp = report.totals.xp - weeklyXp, questGold = report.totals.gold - weeklyGold
  const roadXp = journeyXp(base.focusMinutes)
  return { ...base, total: base.total + report.totals.xp + roadXp, journeyXp: roadXp, questXp, questGold, chestGold: chestReport(data.sessions, tz, today).gold, journeyGold: journeyGold(base.focusMinutes), questsDone: report.totals.questsDone, perfectDays: report.totals.perfectDays, weeklyXp, weeklyGold, weeklyDone: report.totals.weeklyDone, report }
}
