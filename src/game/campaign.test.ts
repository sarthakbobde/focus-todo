import { describe, expect, it } from 'vitest'
import { addDays } from '../time'
import type { Session, Unlock } from '../types'
import { BATTLE } from './balance'
import { battleReport } from './battle'
import { ENEMIES, enemyForDay, isBossDay, weekQueue, weekStartOf, weekdayIndex } from './enemies'

const MIN = 60_000, TZ = 'UTC'
const MON = BATTLE.campaignStart // a Monday
const d = (n: number) => addDays(MON, n)
const at = (day: string, hour = 9) => Date.parse(`${day}T${String(hour).padStart(2, '0')}:00:00Z`)
// n sessions on a day, two hours apart: 25 minutes each, or 120-minute ones for a huge day (n <= 11 so they stay inside the day)
const sessionsOn = (day: string, n: number, minutes = 25): Session[] => Array.from({ length: n }, (_, i) => ({ id: `${day}-${i}`, taskId: null, startedAt: at(day, i * 2), durationMs: minutes * MIN, status: 'completed' as const, updatedAt: 1 }))
const play = (plan: Record<number, number>) => Object.entries(plan).flatMap(([i, n]) => sessionsOn(d(+i), n, n > 20 ? 120 : 25))
const report = (sessions: Session[], today: string, unlocks: Unlock[] = []) => battleReport({ sessions, tasks: [], projects: [] }, TZ, undefined, unlocks, today)
const byDay = (r: ReturnType<typeof report>, day: string) => [r.today, ...r.history].find((b) => b.day === day)!
const knights = (n: number): Unlock[] => Array.from({ length: n }, (_, i) => ({ id: `army-knight-${i + 1}`, cost: 1, updatedAt: at(addDays(MON, -30)) }))

describe('the week line-up', () => {
  it('starts on a Monday, and has six different ordinary enemies and a boss on Sunday', () => {
    expect(weekdayIndex(MON)).toBe(0); expect(weekStartOf(d(4))).toBe(MON)
    for (let w = 0; w < 6; w++) {
      const q = weekQueue(addDays(MON, w * 7))
      expect(q).toHaveLength(7); expect(new Set(q.slice(0, 6).map((e) => e.id)).size).toBe(6); expect(q.slice(0, 6).every((e) => !e.boss)).toBe(true); expect(q[6].boss).toBe(true)
      for (let i = 0; i < 7; i++) { const day = addDays(MON, w * 7 + i); expect(enemyForDay(day)).toBe(q[i]); expect(isBossDay(day)).toBe(i === 6) }
    }
    expect(ENEMIES.length).toBeGreaterThan(6)
  })
  it('leaves every day before the start exactly as it was: no backlog, no campaign', () => {
    const r = report(play({ [-3]: 0 }).concat(sessionsOn(addDays(MON, -3), 1)), addDays(MON, -1))
    expect(r.campaign).toBe(false); expect(r.backlog).toEqual([]); expect(r.history.every((b) => !b.campaign && b.helpers.length === 0 && b.survivor === null)).toBe(true)
  })
})

describe('losing leaves a survivor that helps the next enemy', () => {
  // Monday: 8 sessions beat it. Tuesday: nothing. Wednesday: today.
  const r = report(play({ 0: 8, 1: 2 }), d(2))
  it('keeps the enemy on the field, wounded', () => {
    const tue = byDay(r, d(1)); expect(tue.outcome).toBe('lost'); expect(tue.survivor).not.toBeNull()
    expect(tue.survivor!.enemy.id).toBe(enemyForDay(d(1)).id); expect(tue.survivor!.hpLeft).toBeLessThanOrEqual(tue.ownHp); expect(r.backlog).toHaveLength(1)
  })
  it('adds a share of its HP to the next fight', () => {
    const wed = r.today; expect(wed.helpers).toHaveLength(1)
    expect(wed.reinforce).toBe(Math.round(wed.helpers[0].hpLeft * BATTLE.reinforceShare)); expect(wed.hp).toBe(wed.ownHp + wed.reinforce)
  })
  it('shows the week: Monday won, Tuesday lost with its survivor, Wednesday live, the rest waiting', () => {
    expect(r.week.map((w) => w.state)).toEqual(['won', 'lost', 'live', 'waiting', 'waiting', 'waiting', 'waiting'])
    expect(r.week[1].survivor?.hpLeft).toBe(r.backlog[0].hpLeft); expect(r.week[0].survivor).toBeNull()
  })
})

describe('clearing the backlog', () => {
  it('extra damage after beating the day\'s enemy spills onto survivors, and a fallen survivor pays half its gold', () => {
    const r = report([...play({ 0: 8, 1: 2 }), ...sessionsOn(d(2), 11, 120)], d(3)), wed = byDay(r, d(2))
    expect(wed.outcome).toBe('won'); expect(wed.cleared.map((s) => s.day)).toEqual([d(1)]); expect(wed.clearGold).toBe(Math.round(enemyForDay(d(1)).gold * BATTLE.clearGoldShare))
    expect(r.backlog).toEqual([]); expect(r.loot).toBeGreaterThanOrEqual(wed.gold + wed.clearGold)
  })
  it('a stronger army wears survivors down while you rest', () => {
    const none = report(play({ 0: 8, 1: 2 }), d(4)), strong = report(play({ 0: 8, 1: 2 }), d(4), knights(4))
    const left = (r: ReturnType<typeof report>) => r.backlog.reduce((n, s) => n + s.hpLeft, 0)
    expect(byDay(strong, d(2)).chip).toBeGreaterThan(0); expect(byDay(none, d(2)).chip).toBe(0)
    expect(left(strong)).toBeLessThan(left(none))
  })
  it('beating the boss routs everyone left on the field', () => {
    const r = report([...play({ 0: 8, 1: 2 }), ...sessionsOn(d(6), 11, 120)], d(7)), sun = byDay(r, d(6))
    expect(sun.boss && sun.outcome === 'won').toBe(true); expect(sun.cleared.length).toBeGreaterThan(0); expect(r.backlog).toEqual([])
  })
  it('at most three survivors carry into the next week', () => {
    const r = report(Array.from({ length: 7 }, (_, i) => sessionsOn(d(i), 1)).flat(), d(7)) // a token effort each day, so every fight is lost
    expect(r.backlog.length).toBeLessThanOrEqual(BATTLE.carryCap); expect(r.backlog.length).toBeGreaterThan(0)
  })
})

describe('today is a projection and never changes the field', () => {
  it('a live fight leaves the backlog as it was at the start of the day', () => {
    const lost = report(play({ 0: 8, 1: 2 }), d(2)), more = report(play({ 0: 8, 1: 2, 2: 2 }), d(2))
    expect(more.backlog).toEqual(lost.backlog); expect(more.today.survivor).toBeNull(); expect(more.today.cleared).toEqual([])
  })
})

describe('the Sunday showdown: everyone still on the field joins the boss', () => {
  const SUN = BATTLE.gatherStart // the first showdown Sunday, the day before the campaign
  const wk = (n: number) => addDays(SUN, n - 6) // n = 0 is that week's Monday
  it('brings back the week\'s losses at half their remaining HP, even before the campaign began', () => {
    const r = report([...sessionsOn(wk(0), 8), ...sessionsOn(wk(1), 8), ...sessionsOn(wk(4), 8), ...sessionsOn(wk(5), 8)], SUN) // Wednesday and Thursday missed: one is a rest day (streak freeze), one a loss
    const sun = r.today; expect(sun.boss && sun.showdown).toBe(true)
    const lost = [wk(2), wk(3)].filter((d) => byDay(r, d).outcome === 'lost'); expect(lost).toHaveLength(1)
    expect(sun.helpers.map((h) => h.day)).toEqual(lost)
    expect(sun.reinforce).toBe(Math.round(sun.helpers[0].hpLeft * BATTLE.bossReinforceShare)); expect(sun.hp).toBe(sun.ownHp + sun.reinforce)
  })
  it('never changes an earlier Sunday', () => {
    const last = addDays(SUN, -7), r = report([...sessionsOn(addDays(last, -6), 8)], addDays(last, 1))
    const b = byDay(r, last); expect(b.showdown).toBe(false); expect(b.helpers).toEqual([]); expect(b.reinforce).toBe(0)
  })
  it('beating the boss beats them all: they pay out and their lost days are marked as beaten', () => {
    const r = report([...sessionsOn(wk(0), 8), ...sessionsOn(SUN, 11, 120)], addDays(SUN, 1)) // Tue-Sat lost, then a huge Sunday
    const sun = byDay(r, SUN); expect(sun.outcome).toBe('won'); expect(sun.cleared.length).toBe([1, 2, 3, 4, 5].filter((i) => byDay(r, wk(i)).outcome === 'lost').length); expect(sun.cleared.length).toBeGreaterThanOrEqual(4); expect(sun.clearGold).toBeGreaterThan(0)
    for (let i = 1; i <= 5; i++) { const lost = byDay(r, wk(i)); if (lost.outcome === 'lost') expect(lost.clearedOn).toBe(SUN) }
    expect(r.backlog).toEqual([])
  })
  it('losing the showdown carries at most carryCap of them into the campaign', () => {
    const r = report(sessionsOn(wk(0), 8), addDays(SUN, 1))
    expect(byDay(r, SUN).outcome).toBe('lost'); expect(r.backlog.length).toBeLessThanOrEqual(BATTLE.carryCap); expect(r.today.helpers.length).toBe(r.backlog.length)
  })
})
