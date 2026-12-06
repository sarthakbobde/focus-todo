import { describe, expect, it } from 'vitest'
import type { Session, Task, Unlock } from '../types'
import { addDays } from '../time'
import { BATTLE } from './balance'
import { battleReport } from './battle'
import { ENEMIES, dayNumber, enemyForDay, enemyPixels, isBossDay } from './enemies'

const MIN = 60_000
const TZ = 'UTC'
const at = (day: string, hour = 9) => Date.parse(`${day}T${String(hour).padStart(2, '0')}:00:00Z`)
// `n` 25-minute sessions on a day, two hours apart so there is no combo bonus
const sessionsOn = (day: string, n: number, minutes = 25): Session[] =>
  Array.from({ length: n }, (_, i) => ({ id: `${day}-${i}`, taskId: null, startedAt: at(day, 6 + i * 2), durationMs: minutes * MIN, status: 'completed' as const, updatedAt: 1 }))
const play = (plan: Record<string, number>) => Object.entries(plan).flatMap(([d, n]) => sessionsOn(d, n))
const report = (sessions: Session[], today: string, o: { tasks?: Task[]; unlocks?: Unlock[] } = {}) =>
  battleReport({ sessions, tasks: o.tasks ?? [], projects: [] }, TZ, undefined, o.unlocks ?? [], today)

// the first boss day on or after a start date, so tests can lay out a run of ordinary days around it
const bossOnOrAfter = (from: string) => { let d = from; while (!isBossDay(d)) d = addDays(d, 1); return d }
const BOSS = bossOnOrAfter('2026-06-01')
const FIRST = addDays(BOSS, 1) // FIRST..FIRST+5 contain no boss day

describe('enemies', () => {
  it('are picked from the date alone, every Sunday is a boss, and every enemy has a sprite', () => {
    expect(enemyForDay('2026-06-10')).toBe(enemyForDay('2026-06-10'))
    expect(isBossDay(BOSS) && enemyForDay(BOSS).boss).toBe(true); expect(new Date(`${BOSS}T12:00:00Z`).getUTCDay()).toBe(0) // a Sunday
    expect(isBossDay('2026-12-06')).toBe(true); expect(isBossDay('2026-12-07')).toBe(false) // Sun 6 Dec 2026, Mon 7 Dec
    expect(isBossDay(addDays(BOSS, 7))).toBe(true); expect(isBossDay(addDays(BOSS, 3))).toBe(false)
    for (let i = 0; i < 28; i++) { const d = addDays('2026-06-01', i); expect(enemyForDay(d).boss, d).toBe(isBossDay(d)) }
    expect(dayNumber('1970-01-02')).toBe(1)
    for (const e of ENEMIES) { const px = enemyPixels(e.id); expect(px.rects.length, e.id).toBeGreaterThan(30); expect(px.rects.every((r) => r.x >= 0 && r.x + r.w <= px.w && r.y >= 0 && r.y < px.h), e.id).toBe(true) }
    const looks = new Set(ENEMIES.map((e) => JSON.stringify(enemyPixels(e.id).rects))); expect(looks.size).toBe(ENEMIES.length)
  })
  it('vary from day to day instead of walking through the list', () => {
    const names = new Set(Array.from({ length: 21 }, (_, i) => enemyForDay(addDays('2026-06-01', i)).id))
    expect(names.size).toBeGreaterThan(4)
  })
})

describe('the fight', () => {
  it('with no history today is a live fight with nothing dealt yet', () => {
    const r = report([], '2026-06-10')
    expect(r.today).toMatchObject({ day: '2026-06-10', outcome: 'live', damage: 0, defeated: false, gold: 0 })
    expect(r.history).toEqual([]); expect(r.winStreak).toBe(0); expect(r.loot).toBe(0); expect(r.yesterday).toBeNull()
  })
  it('damage is the session XP (minutes x combo) times the hero multiplier, and HP drops live', () => {
    const r = report(sessionsOn(FIRST, 1), FIRST)
    expect(r.today.damage).toBe(Math.round(25 * r.today.power.multiplier))
    expect(r.today.outcome).toBe('live'); expect(r.today.sessions).toBe(1)
  })
  it('back-to-back sessions hit harder (the combo counts)', () => {
    const chain: Session[] = [0, 1, 2].map((i) => ({ id: `c${i}`, taskId: null, startedAt: at(FIRST, 8) + i * 26 * MIN, durationMs: 25 * MIN, status: 'completed', updatedAt: 1 }))
    expect(report(chain, FIRST).today.damage).toBeGreaterThan(report(sessionsOn(FIRST, 3), FIRST).today.damage)
  })
  it('an interrupted session or a deleted one deals nothing', () => {
    const s: Session[] = [{ ...sessionsOn(FIRST, 1)[0], status: 'abandoned' }, { ...sessionsOn(FIRST, 1)[0], id: 'del', deleted: true }]
    expect(report(s, FIRST).today.damage).toBe(0)
  })
  it('a finished task hits too', () => {
    const task: Task = { id: 't', title: 't', projectId: null, estimate: 1, priority: 0, dueDate: null, completed: true, completedAt: at(FIRST, 15), createdAt: 1, updatedAt: 1 }
    const r = report([], FIRST, { tasks: [task] })
    expect(r.today.tasks).toBe(1); expect(r.today.damage).toBe(Math.round(BATTLE.taskDamage * r.today.power.multiplier))
  })
  it('you can already win today while the fight is live, but loot only comes when the day resolves', () => {
    const r = report(sessionsOn(FIRST, 6), FIRST)
    expect(r.today).toMatchObject({ outcome: 'live', defeated: true, gold: 0 }); expect(r.loot).toBe(0); expect(r.wins).toBe(0)
  })
  it('uses the local day (a late-evening UTC session is already tomorrow in Kolkata)', () => {
    const late: Session = { id: 'l', taskId: null, startedAt: Date.parse(`${FIRST}T22:30:00Z`), durationMs: 25 * MIN, status: 'completed', updatedAt: 1 }
    const kolkata = battleReport({ sessions: [late], tasks: [], projects: [] }, 'Asia/Kolkata', undefined, [], addDays(FIRST, 1))
    expect(kolkata.today.sessions).toBe(1); expect(kolkata.history).toHaveLength(0)
  })
})

describe('balance: an ordinary day is a fair fight with the starter hero', () => {
  it('about five 25-minute sessions beat every ordinary enemy, and a single session never does', () => {
    for (let i = 0; i < 28; i++) {
      const day = addDays('2026-06-01', i); if (isBossDay(day)) continue
      const win = report(sessionsOn(day, 5), addDays(day, 1)).history[0]
      const weak = report(sessionsOn(day, 1), addDays(day, 1)).history[0]
      expect(win.outcome, `${day} ${win.enemy.id} ${win.damage}/${win.hp}`).toBe('won')
      expect(weak.outcome, `${day} ${weak.enemy.id}`).toBe('lost')
    }
  })
  it('a skipped day after you have started is a loss, and an ordinary enemy is never beaten by less than three sessions', () => {
    const r = report(play({ [FIRST]: 5 }), addDays(FIRST, 3))
    expect(r.history.map((b) => b.outcome)).toEqual(['lost', 'frozen', 'won']) // newest first: the first miss is forgiven by the weekly freeze, the second is a loss
    for (let i = 0; i < 28; i++) { const day = addDays('2026-06-01', i); if (isBossDay(day)) continue; expect(report(sessionsOn(day, 3), addDays(day, 1)).history[0].outcome, day).toBe('lost') }
  })
  it('a boss is tougher than any ordinary enemy', () => {
    const boss = report(sessionsOn(BOSS, 1), addDays(BOSS, 1)).history[0], plain = report(sessionsOn(FIRST, 1), addDays(FIRST, 1)).history[0]
    expect(boss.boss).toBe(true); expect(boss.hp).toBeGreaterThan(plain.hp); expect(boss.enemy.gold).toBeGreaterThan(plain.enemy.gold)
  })
})

describe('win streak and loot', () => {
  it('a missed day in a NEW week gets that week\'s own freeze too', () => {
    const d = (n: number) => addDays(FIRST, 4 + n) // FIRST is a Monday, so d(0) is a Friday: Fri Sat Sun are one week, Mon Tue the next
    const r = report(play({ [d(0)]: 5, [d(1)]: 5, [d(3)]: 5 }), d(5))
    expect(r.history.map((b) => b.outcome).reverse()).toEqual(['won', 'won', 'frozen', 'won', 'frozen'])
    expect(r.winStreak).toBe(3)
  })
  it('a missed day inside a streak uses the weekly freeze: it is a rest day, not a loss, and the streak waits', () => {
    const d = (n: number) => addDays(FIRST, n)
    const r = report(play({ [d(0)]: 5, [d(1)]: 5, [d(3)]: 5 }), d(4))
    expect(r.history.map((b) => b.outcome).reverse()).toEqual(['won', 'won', 'frozen', 'won'])
    expect(r.winStreak).toBe(3); expect(r.wins).toBe(3); expect(r.losses).toBe(0)
  })
  it('a second miss in the same week is a real loss and resets the streak', () => {
    const d = (n: number) => addDays(FIRST, n)
    const r = report(play({ [d(0)]: 5, [d(1)]: 5 }), d(4)) // days 2 and 3 skipped
    expect(r.winStreak).toBe(0); expect(r.losses).toBeGreaterThan(0); expect(r.bestWinStreak).toBe(2)
  })
  it('losing to a boss does not break the streak', () => {
    const r = report(play({ [addDays(BOSS, -2)]: 5, [addDays(BOSS, -1)]: 5, [BOSS]: 1, [addDays(BOSS, 1)]: 5 }), addDays(BOSS, 2))
    const outcomes = Object.fromEntries(r.history.map((b) => [b.day, b.outcome]))
    expect(outcomes[BOSS]).toBe('lost'); expect(r.winStreak).toBe(3)
  })
  it('total loot is the gold of every resolved win and nothing else', () => {
    const r = report(play({ [FIRST]: 5, [addDays(FIRST, 1)]: 5, [addDays(FIRST, 2)]: 5 }), addDays(FIRST, 2))
    const wins = r.history.filter((b) => b.outcome === 'won')
    expect(wins).toHaveLength(2); expect(r.loot).toBe(wins.reduce((a, b) => a + b.enemy.gold, 0))
    expect(r.today.gold).toBe(0)
  })
})

describe('your hero in the fight', () => {
  const owned = (id: string, day: string): Unlock => ({ id, cost: 100, updatedAt: at(day, 12) })
  it('gear you own raises damage and shrinks the enemy, and you always fight in the best you own', () => {
    const base = report(sessionsOn(FIRST, 3), FIRST).today
    const geared = report(sessionsOn(FIRST, 3), FIRST, { unlocks: [owned('weapon-trident', FIRST), owned('shield-dragon', FIRST), owned('weapon-iron', FIRST)] }).today
    expect(geared.power.gear.strength).toBe(6) // the trident, not the iron sword
    expect(geared.power.gear.resolve).toBe(10)
    expect(geared.damage).toBeGreaterThan(base.damage); expect(geared.hp).toBeLessThan(base.hp)
  })
  it('past battles never change when you buy something later', () => {
    const sessions = play({ [FIRST]: 5, [addDays(FIRST, 1)]: 2, [addDays(FIRST, 2)]: 5 }), today = addDays(FIRST, 4)
    const before = report(sessions, today)
    const after = report(sessions, today, { unlocks: [owned('weapon-trident', today), owned('shield-dragon', today), owned('armor-dragon', today)] })
    expect(after.history).toEqual(before.history) // every resolved day is identical
    expect(after.today.damage + after.today.hp).not.toBe(before.today.damage + before.today.hp) // only today's fight reflects the new gear
  })
  it('a purchase counts from the day it was made, not before', () => {
    const sessions = play({ [FIRST]: 4, [addDays(FIRST, 1)]: 4 }), bought = addDays(FIRST, 1)
    const r = report(sessions, addDays(FIRST, 2), { unlocks: [owned('weapon-trident', bought)] })
    const byDay = Object.fromEntries(r.history.map((b) => [b.day, b]))
    expect(byDay[FIRST].power.gear.strength).toBe(0); expect(byDay[bought].power.gear.strength).toBe(6)
  })
  it('a deleted purchase gives nothing', () => {
    const r = report(sessionsOn(FIRST, 1), FIRST, { unlocks: [{ ...owned('weapon-trident', FIRST), deleted: true }] })
    expect(r.today.power.gear.strength).toBe(0)
  })
  it('enemies grow with your base stats, so training alone never makes the day trivial', () => {
    const young = report(sessionsOn(FIRST, 4), FIRST).today
    const veteran = report([...Array.from({ length: 10 }, (_, i) => sessionsOn(addDays(FIRST, -40 + i), 4, 120)).flat(), ...sessionsOn(FIRST, 4)], FIRST).today
    expect(veteran.power.base.strength).toBeGreaterThan(young.power.base.strength)
    expect(veteran.hp / young.hp).toBeGreaterThan(1.3)
    // and yet the starter hero's damage-to-HP ratio is about the same, which is what keeps a normal day a fair fight
    expect(Math.abs(veteran.damage / veteran.hp - young.damage / young.hp)).toBeLessThan(0.1)
  })
})
