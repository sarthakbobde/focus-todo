// The daily battle. Everything here is derived from the sessions, tasks and purchases you already have: there is no
// stored battle state, so it is retroactive and two devices always agree.
//
// A day's fight: the enemy comes from the date; your damage is that day's focus (minutes x combo, the same number that
// earns XP) plus a hit per finished task, multiplied by your hero. Today's fight is LIVE (HP drops as you work). At
// midnight it resolves: damage >= HP is a win (gold loot), otherwise a loss (no loot, win streak broken). A loss never
// takes anything away. Past days are computed with what you had THEN (stats from that day's history, gear you had already
// bought), so buying a sword today can never turn last month's loss into a win.
import { sessionDay, type Data } from '../reports/compute'
import { addDays, dayKey } from '../time'
import type { Goal, Unlock } from '../types'
import { BATTLE, STATS } from './balance'
import { rewardedTasks } from './taskSeries'
import { armyOn, armySummary, armyUnits } from './army'
import { enemyForDay, inCampaign, isBossDay, weekdayIndex, weekStartOf, type Enemy } from './enemies'
import { petBonusOn, stableOf } from './pets'
import { streakStats } from './streak'
import { CATALOG, type Bonus, type Category } from './unlocks'
import { analyzeSessions } from './xp'

export type Outcome = 'won' | 'lost' | 'frozen' | 'live'
export interface Stats { strength: number; focus: number; resolve: number }
export interface Hit { at: number; damage: number; kind: 'session' | 'task' }
/** An enemy you did not finish: it stays on the field, wounded, and helps the next enemies until it is cleared. */
export interface Survivor { day: string; enemy: Enemy; hpLeft: number; hpMax: number }
export type WeekState = Outcome | 'waiting'
export interface WeekSlot { day: string; enemy: Enemy; state: WeekState; survivor: Survivor | null }
export interface Battle {
  day: string; enemy: Enemy; boss: boolean
  hp: number // the enemy's HP for this day, INCLUDING the help of the survivors on the field
  ownHp: number // the day's enemy alone
  campaign: boolean // the weekly campaign rules apply to this day
  helpers: Survivor[] // survivors on the field at the start of the day (they add `reinforce` HP)
  reinforce: number
  survivor: Survivor | null // set when you lost: the day's enemy stays, wounded
  cleared: Survivor[] // survivors that fell this day (your extra damage, your army, or the boss)
  showdown: boolean // a Sunday showdown: everyone still on the field fights beside the boss
  clearedOn: string | null // for a lost day: the day its enemy was finally beaten (by the boss, your army or extra damage)
  chip: number // HP your army wore off the survivors this day
  clearGold: number
  damage: number // what you dealt
  sessions: number; tasks: number
  hits: Hit[] // the blows of the day in time order, for the replay; they add up to `damage`
  outcome: Outcome // 'live' is today, not yet over
  defeated: boolean // damage >= hp (for today this can already be true: you may win early)
  gold: number // loot, paid only for a resolved win
  power: { base: Stats; gear: Stats; army: { counts: Record<string, number>; bonus: number; size: number }; pets: { pets: number; mounts: number; bonus: number }; multiplier: number } // what your hero and army had that day
}
export interface BattleReport {
  today: Battle
  history: Battle[] // resolved days, newest first
  winStreak: number; bestWinStreak: number; wins: number; losses: number
  loot: number // total gold from resolved wins and cleared survivors
  yesterday: Battle | null
  campaign: boolean
  backlog: Survivor[] // survivors on the field right now
  week: WeekSlot[] // this week's line-up, Monday to Sunday
}

const GEAR_SLOTS: Category[] = ['weapon', 'shield', 'armor', 'costume']
const B0: Bonus = {}
// How much one point of each stat is worth in a fight, so "best gear" means the same thing everywhere.
const score = (b: Bonus) => (b.strength ?? 0) * BATTLE.strengthPower + (b.focus ?? 0) * BATTLE.focusPower + (b.resolve ?? 0) * BATTLE.resolveShrink

interface Day { dmg: number; minutes: number; long: number; sessions: number; tasks: number; blows: { at: number; raw: number; kind: Hit['kind'] }[] }
const blank = (): Day => ({ dmg: 0, minutes: 0, long: 0, sessions: 0, tasks: 0, blows: [] })

/** An enemy's HP against a hero with these stats (also used to preview the next boss). */
export function enemyHp(enemy: Enemy, base: Stats, total: Stats): number {
  const scale = 1 + BATTLE.strengthPower * base.strength + BATTLE.focusPower * base.focus
  const shrink = 1 - Math.min(BATTLE.resolveCap, BATTLE.resolveShrink * total.resolve)
  return Math.max(1, Math.round(BATTLE.baseHp * enemy.hp * scale * shrink))
}

export function battleReport(data: Data, tz: string, goal: Goal | undefined, unlocks: Unlock[], today: string): BattleReport {
  // ---- one pass over the history, grouped by day ----
  const days = new Map<string, Day>()
  const at = (d: string) => { let v = days.get(d); if (!v) days.set(d, (v = blank())); return v }
  for (const r of analyzeSessions(data.sessions).rows) {
    const d = at(sessionDay(r.session, tz)), min = r.minutes
    d.dmg += r.xp // minutes x combo: exactly what the session earned in XP
    d.blows.push({ at: r.session.startedAt + r.session.durationMs, raw: r.xp, kind: 'session' })
    d.minutes += min; d.sessions++
    if (min >= STATS.longSessionMin) d.long++
  }
  for (const t of rewardedTasks(data.tasks, tz)) if (t.completedAt) { const d = at(dayKey(t.completedAt, tz)); d.tasks++; d.blows.push({ at: t.completedAt, raw: BATTLE.taskDamage, kind: 'task' }) }
  const first = [...days.keys()].filter((k) => k <= today).sort()[0]

  // ---- what you could do on each day ----
  const longestByDay = new Map<string, number>()
  const st = streakStats(data, tz, today, goal, undefined, longestByDay)
  const frozen = new Set(st.frozenDays)
  const boughtOn = new Map<string, string>() // item id -> the local day you bought it
  for (const u of unlocks) if (!u.deleted) boughtOn.set(u.id, dayKey(u.updatedAt, tz))
  const gearAt = (day: string): Stats => { // you always fight in the best gear you owned that day
    const sum: Stats = { strength: 0, focus: 0, resolve: 0 }
    for (const slot of GEAR_SLOTS) {
      let best = B0, bestScore = 0
      for (const i of CATALOG) {
        if (i.category !== slot || !i.bonus) continue
        const owned = i.cost === 0 || (boughtOn.get(i.id) ?? '9999') <= day
        if (owned && score(i.bonus) > bestScore) { best = i.bonus; bestScore = score(i.bonus) }
      }
      sum.strength += best.strength ?? 0; sum.focus += best.focus ?? 0; sum.resolve += best.resolve ?? 0
    }
    return sum
  }

  const allUnits = armyUnits(unlocks), collection = stableOf(data.sessions, unlocks, tz).pets
  const out: Battle[] = []
  let backlog: Survivor[] = []
  let cumMin = 0, cumLong = 0, longest = 0
  const start = first ?? today
  for (let day = start; day <= today; day = addDays(day, 1)) {
    const a = days.get(day) ?? blank()
    cumMin += a.minutes; cumLong += a.long; longest = longestByDay.get(day) ?? longest
    const base: Stats = {
      strength: 1 + Math.floor(cumMin / STATS.strengthPerMinutes), focus: 1 + cumLong * STATS.focusPerLongSession, resolve: 1 + longest * STATS.resolvePerStreakDay,
    }
    const gear = gearAt(day)
    const total = { strength: base.strength + gear.strength, focus: base.focus + gear.focus, resolve: base.resolve + gear.resolve }
    const enemy = enemyForDay(day), boss = isBossDay(day)
    // Enemies grow as you do (by your BASE stats), so training alone never makes a day trivial; gear, resolve and combos are your edge.
    const ownHp = enemyHp(enemy, base, total)
    const camp = inCampaign(day), showdown = boss && day >= BATTLE.gatherStart
    // On a showdown Sunday before the campaign began, the week's losses come back for the big fight (worked out the
    // same way a campaign survivor is). Only Sundays from gatherStart on are affected, so no past result changes.
    const weekLosses = (): Survivor[] => out.filter((x) => x.day >= weekStartOf(day) && x.outcome === 'lost' && !x.boss)
      .map((x) => ({ day: x.day, enemy: x.enemy, hpLeft: Math.max(1, Math.round(x.ownHp * (1 - Math.min(0.99, x.damage / x.hp)))), hpMax: x.ownHp }))
    const field = camp || showdown
    const helpers = camp ? backlog : showdown ? weekLosses() : []
    const reinforce = Math.round(helpers.reduce((n, h) => n + h.hpLeft, 0) * (showdown ? BATTLE.bossReinforceShare : BATTLE.reinforceShare))
    const hp = ownHp + reinforce
    const army = armySummary(armyOn(allUnits, day, tz))
    const pets = petBonusOn(collection, day, tz)
    const multiplier = 1 + BATTLE.strengthPower * total.strength + BATTLE.focusPower * total.focus + army.bonus + pets.bonus
    const damage = Math.round((a.dmg + a.tasks * BATTLE.taskDamage) * multiplier)
    const defeated = damage >= hp
    // Each blow is scaled like the total; rounding drift goes on the last one so the blows add up to the damage exactly.
    const hits: Hit[] = a.blows.slice().sort((x, y) => x.at - y.at).map((b) => ({ at: b.at, kind: b.kind, damage: Math.round(b.raw * multiplier) }))
    if (hits.length) hits[hits.length - 1].damage = Math.max(0, hits[hits.length - 1].damage + (damage - hits.reduce((s, h) => s + h.damage, 0)))
    const outcome: Outcome = day === today ? 'live' : defeated ? 'won' : frozen.has(day) ? 'frozen' : 'lost'
    // ---- the campaign: what the day does to the field ----
    let next = field ? helpers.map((h) => ({ ...h })) : []
    const cleared: Survivor[] = []
    let survivor: Survivor | null = null, chip = 0
    const hurt = (amount: number) => { // wear the oldest survivors down first
      while (amount > 0 && next.length) {
        const h = next[0]
        if (h.hpLeft > amount) { h.hpLeft -= amount; amount = 0 } else { amount -= h.hpLeft; cleared.push(next.shift()!) }
      }
    }
    if (field) {
      if (defeated) { if (boss) { cleared.push(...next); next = [] } else hurt(damage - hp) } // the boss falling routs everyone; extra damage spills onto survivors
      else if (outcome === 'lost') survivor = { day, enemy, hpLeft: Math.max(1, Math.round(ownHp * (1 - Math.min(0.99, damage / hp)))), hpMax: ownHp }
      if (day !== today) { chip = Math.round(army.bonus * BATTLE.armyClear * ownHp); hurt(chip) } // the army fights on while you rest
      if (survivor && day !== today) next.push(survivor)
      if (weekdayIndex(day) === 6 && next.length > BATTLE.carryCap) next = next.slice(0, BATTLE.carryCap) // the rest flee at the week's end
    }
    const clearGold = outcome === 'live' ? 0 : cleared.reduce((n, h) => n + Math.round(h.enemy.gold * BATTLE.clearGoldShare), 0)
    if (day !== today) backlog = next
    out.push({ day, enemy, boss, hp, ownHp, campaign: camp, helpers, reinforce, survivor: outcome === 'lost' ? survivor : null, cleared, showdown, clearedOn: null, chip, clearGold, damage, sessions: a.sessions, tasks: a.tasks, hits, outcome, defeated, gold: outcome === 'won' ? enemy.gold : 0, power: { base, gear, army, pets, multiplier } })
  }

  // mark each lost day whose enemy fell later, so the log can show it was beaten in the end
  const byDayAll = new Map(out.map((b) => [b.day, b]))
  for (const b of out) if (b.outcome !== 'live') for (const c of b.cleared) { const lost = byDayAll.get(c.day); if (lost) lost.clearedOn = b.day }
  const todayBattle = out[out.length - 1]
  const resolved = out.slice(0, -1)
  let streak = 0, best = 0, wins = 0, losses = 0, loot = 0
  for (const b of resolved) {
    loot += b.clearGold // survivors that fell pay out whatever the day's own result was
    if (b.outcome === 'won') { streak++; wins++; loot += b.gold; best = Math.max(best, streak) }
    else if (b.outcome === 'lost') { losses++; if (!b.boss) streak = 0 } // losing to a boss is a bonus fight missed, not a broken streak
    // 'frozen': a rest day, the streak simply waits
  }
  const history = resolved.slice().reverse()
  // this week's line-up: what happened to each enemy so far, and who is still on the field
  const wkStart = weekStartOf(today), byDay = new Map(out.map((b) => [b.day, b]))
  const week: WeekSlot[] = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(wkStart, i), b = byDay.get(d)
    return { day: d, enemy: enemyForDay(d), state: (b ? b.outcome : 'waiting') as WeekState, survivor: backlog.find((h) => h.day === d) ?? null }
  })
  return { today: todayBattle, history, winStreak: streak, bestWinStreak: best, wins, losses, loot, yesterday: history[0] ?? null, campaign: inCampaign(today), backlog, week }
}
