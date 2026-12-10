// XP and levels. Everything here is a pure function of the sessions and tasks we already store, so it
// works retroactively on existing history, merges across devices with no conflicts, and the rules can be
// tuned later without migrating any data.
import { dailyValues, type Data } from '../reports/compute'
import type { Goal, Session } from '../types'
import { rewardedTasks } from './taskSeries'

export const XP = {
  perMinute: 1,
  comboStep: 0.1, // +10% per back-to-back session...
  comboCap: 1.5, // ...up to +50%
  chainGapMs: 30 * 60_000, // "back to back" = next session starts within 30 min of the previous one ending
  maxMinutesPerSession: 120, // a forgotten stopwatch must not mint unlimited XP
  taskDone: 20,
  goalDay: 50,
}

const isDone = (s: Session) => (s.status ?? 'completed') === 'completed'

/** `minutes`: the focus this session adds, after any overlap with earlier sessions (you cannot focus twice at once), capped per session. */
export interface Analyzed { session: Session; chain: number; xp: number; minutes: number }

// One chronological pass. An interrupted (abandoned) session breaks the combo and the unbroken run, and earns nothing.
export function analyzeSessions(sessions: Session[]) {
  const live = sessions.filter((s) => !s.deleted).sort((a, b) => a.startedAt - b.startedAt)
  const rows: Analyzed[] = []
  let chain = 0, run = 0, prevEnd = -Infinity, longestChain = 0, longestRun = 0, covered = -Infinity
  for (const s of live) {
    if (!isDone(s)) { chain = 0; run = 0; continue }
    // Time already covered by an earlier session counts once: logging the same hour twice must not pay twice.
    const end = s.startedAt + s.durationMs, fresh = end - Math.max(s.startedAt, covered)
    covered = Math.max(covered, end)
    if (fresh < 60_000) continue // entirely inside another session: a duplicate, not a session
    chain = chain > 0 && s.startedAt - prevEnd <= XP.chainGapMs ? chain + 1 : 1
    run += 1
    prevEnd = Math.max(prevEnd, end)
    const minutes = Math.min(fresh / 60_000, XP.maxMinutesPerSession)
    rows.push({ session: s, chain, xp: minutes * XP.perMinute * comboMultiplier(chain), minutes })
    longestChain = Math.max(longestChain, chain)
    longestRun = Math.max(longestRun, run)
  }
  return { rows, longestChain, longestRun }
}

export const comboMultiplier = (chain: number) => Math.min(XP.comboCap, 1 + XP.comboStep * Math.max(0, chain - 1))

// The combo as it stands at time `at`: how many back-to-back sessions are in the chain, the multiplier the NEXT
// session would earn, and how long until the chain lapses. While a focus session is running pass its start time
// as `at` (it counts as back-to-back if it STARTED within the gap, however long it then takes).
// Split in two so a UI that ticks several times a second only redoes the cheap part: `comboBase` scans the history
// (memoise it on the sessions array), `comboAt` just does arithmetic with the clock.
export interface ComboBase { end: number; chain: number }
export function comboBase(sessions: Session[]): ComboBase | null {
  const live = sessions.filter((s) => !s.deleted).sort((a, b) => a.startedAt - b.startedAt)
  const last = live[live.length - 1]
  if (!last || !isDone(last)) return null // nothing yet, or the last session was given up: the combo is broken
  const row = analyzeSessions(live).rows.find((r) => r.session.id === last.id)
  return row ? { end: last.startedAt + last.durationMs, chain: row.chain } : null
}
export function comboAt(base: ComboBase | null, at: number) {
  const none = { chain: 0, next: 1, msLeft: 0 }
  if (!base) return none
  const msLeft = base.end + XP.chainGapMs - at
  return msLeft > 0 ? { chain: base.chain, next: comboMultiplier(base.chain + 1), msLeft } : none
}
export const currentCombo = (sessions: Session[], at: number) => comboAt(comboBase(sessions), at)

export interface XpBreakdown { total: number; focus: number; tasks: number; goals: number; longestChain: number; longestRun: number; focusMinutes: number; tasksDone: number; goalDays: number }

export function computeXp(data: Data, tz: string, goal: Goal | undefined, today: string): XpBreakdown {
  const { rows, longestChain, longestRun } = analyzeSessions(data.sessions)
  const focus = rows.reduce((a, r) => a + r.xp, 0)
  const tasksDone = rewardedTasks(data.tasks, tz).length // a repeating task pays once per day, however many copies you tick
  const tasks = tasksDone * XP.taskDone
  const focusMinutes = rows.reduce((a, r) => a + r.minutes, 0) // no combo: gold and stats use plain minutes
  let goalDays = 0
  if (goal && !goal.deleted && goal.target > 0) {
    for (const v of dailyValues(data, tz, goal.metric, { from: '0000-01-01', to: today }).values()) if (v >= goal.target) goalDays += 1
  }
  const goals = goalDays * XP.goalDay
  return { total: Math.round(focus + tasks + goals), focus: Math.round(focus), tasks, goals, longestChain, longestRun, focusMinutes, tasksDone, goalDays }
}

// ---- levels: level L starts at 50·L·(L-1) XP  (L2=100, L3=300, L4=600, L5=1000, ...) ----
const TITLES: [number, string][] = [[1, 'Seedling'], [3, 'Sprout'], [5, 'Sapling'], [8, 'Grower'], [12, 'Focused'], [17, 'Deep Worker'], [23, 'Flow Master'], [31, 'Zen Master']]

export const xpAtLevel = (level: number) => 50 * level * (level - 1)
export const levelForXp = (xp: number) => Math.max(1, Math.floor((1 + Math.sqrt(1 + (4 * Math.max(0, xp)) / 50)) / 2))
export const titleForLevel = (level: number) => [...TITLES].reverse().find(([min]) => level >= min)![1]

export function levelInfo(xp: number) {
  const level = levelForXp(xp)
  const floor = xpAtLevel(level), next = xpAtLevel(level + 1)
  return { level, title: titleForLevel(level), into: xp - floor, span: next - floor, toNext: next - xp, progress: (xp - floor) / (next - floor) }
}
