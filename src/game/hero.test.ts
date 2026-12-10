import { journeyGold } from './journey'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { serialize, useStore } from '../store'
import type { Session, Task } from '../types'
import { GEAR } from './gear'
import { baseStats, gearBonus, goldEarned, heroStats } from './hero'
import { CATALOG, DEFAULT_KEY, GEAR_CATEGORIES, effectiveKey, equippedKeys, spendableGold, spendableXp, spentGold, spentXp } from './unlocks'
import { gameFor } from './useGame'
import { computeXp } from './xp'
// These tests are about spending rules; the Long Road's landmark rewards are tested in journey.test.ts.
vi.mock('./journey', async (orig) => ({ ...(await orig<typeof import('./journey')>()), journeyGold: () => 0, journeyXp: () => 0, relicsFound: () => ({ found: [], bonus: { strength: 0, focus: 0, resolve: 0 } }) }))

const MIN = 60_000, DAY = 86_400_000
const s = () => useStore.getState()
const ses = (id: string, startedAt: number, minutes: number, status: Session['status'] = 'completed'): Session => ({ id, taskId: null, startedAt, durationMs: minutes * MIN, status, updatedAt: 1 })
const xpOf = (sessions: Session[], tasks: Task[] = []) => computeXp({ sessions, tasks, projects: [] }, 'UTC', undefined, '2026-06-01')
const give = (n: number, minutes = 25) => {
  const base = new Date(Date.now() - 100 * DAY).setHours(12, 30, 0, 0) // midday: no "before 9" / "after 18" quests fire
  useStore.setState({ sessions: Array.from({ length: n }, (_, i) => ses(`x${i}`, base + i * DAY, minutes)) })
}
const u = (id: string, cost: number) => ({ id, cost, updatedAt: 1 })

beforeEach(() => { s().resetData(); useStore.setState({ settings: { ...s().settings, weapon: 'wooden', shield: 'wooden', armor: 'cloth', costume: 'none' } }) })

describe('gear catalogue', () => {
  it('has unique ids, every slot has one free starter that is the default key, and all gear is paid in gold', () => {
    expect(new Set(CATALOG.map((i) => i.id)).size).toBe(CATALOG.length)
    for (const c of GEAR_CATEGORIES) {
      const items = GEAR.filter((i) => i.category === c.id)
      expect(items.filter((i) => i.cost === 0).map((i) => i.key), c.id).toEqual([DEFAULT_KEY[c.id]])
      expect(items.length, c.id).toBeGreaterThan(3)
    }
    expect(GEAR.every((i) => i.currency === 'gold' && Number.isInteger(i.cost) && i.id === `${i.category}-${i.key}`)).toBe(true)
  })
  it('more expensive gear in a slot is never weaker than cheaper gear', () => {
    const power = (i: (typeof GEAR)[number]) => Object.values(i.bonus ?? {}).reduce((a, b) => a + b, 0)
    for (const c of GEAR_CATEGORIES.filter((x) => x.id !== 'costume')) { // costumes are partly cosmetic (a top hat is free of stats)
      const items = GEAR.filter((i) => i.category === c.id).sort((a, b) => a.cost - b.cost)
      for (let i = 1; i < items.length; i++) expect(power(items[i]), `${items[i].id} vs ${items[i - 1].id}`).toBeGreaterThanOrEqual(power(items[i - 1]))
    }
  })
  it('starter gear gives no bonus', () => {
    expect(gearBonus(equippedKeys({ ...s().settings }, []))).toEqual({ strength: 0, focus: 0, resolve: 0 })
  })
})

describe('gold', () => {
  it('is plain focused minutes, with no combo bonus', () => {
    const t = Date.parse('2026-05-10T09:00:00Z')
    const back2back = [ses('a', t, 25), ses('b', t + 26 * MIN, 25)] // 2nd one gets the combo, so XP > 50
    const x = xpOf(back2back)
    expect(x.total).toBeGreaterThan(50)
    expect(goldEarned(x)).toBe(50)
  })
  it('caps a forgotten session at the XP limit, ignores interrupted and deleted ones, and adds tasks and goal days', () => {
    const t = Date.parse('2026-05-10T09:00:00Z')
    const sessions = [ses('long', t, 600), ses('gone', t + DAY, 25, 'abandoned'), { ...ses('del', t + 2 * DAY, 25), deleted: true }]
    expect(goldEarned(xpOf(sessions))).toBe(120)
    const task = (id: string, done: boolean): Task => ({ id, title: id, projectId: null, estimate: 1, priority: 0, dueDate: null, completed: done, completedAt: done ? 1 : null, createdAt: 1, updatedAt: 1 })
    expect(goldEarned(xpOf(sessions, [task('a', true), task('b', true), task('c', false)]))).toBe(120 + 20)
    expect(goldEarned({ focusMinutes: 0, tasksDone: 0, goalDays: 3 })).toBe(75)
  })
  it('spending gold and spending XP are separate wallets', () => {
    const unlocks = [u('weapon-iron', 150), u('sound-chime', 100)]
    expect(spentGold(unlocks)).toBe(150); expect(spentXp(unlocks)).toBe(100)
    expect(spendableGold(200, unlocks)).toBe(50); expect(spendableXp(200, unlocks)).toBe(100)
    expect(spentXp([u('removed-item', 40)])).toBe(40) // an unknown id is treated as XP, like before gear existed
    expect(spendableGold(10, unlocks)).toBe(0) // never negative
  })
})

describe('hero stats come from history', () => {
  const t = Date.parse('2026-05-10T09:00:00Z')
  it('start at 1', () => expect(baseStats([], { focusMinutes: 0 }, 0)).toEqual({ strength: 1, focus: 1, resolve: 1 }))
  it('Strength: +1 per focused hour. Focus: +1 per session of 45 min or more. Resolve: +1 per longest-streak day', () => {
    const sessions = [ses('a', t, 50), ses('b', t + DAY, 44), ses('c', t + 2 * DAY, 90), ses('d', t + 3 * DAY, 60, 'abandoned'), { ...ses('e', t + 4 * DAY, 60), deleted: true }]
    expect(baseStats(sessions, { focusMinutes: 184 }, 5)).toEqual({ strength: 1 + 3, focus: 1 + 2, resolve: 1 + 5 })
  })
  it('gear adds on top, and an equipped piece that is not owned adds nothing', () => {
    const owned = [u('weapon-axe', 350), u('shield-gold', 400)]
    const settings = { ...s().settings, weapon: 'axe', shield: 'gold', armor: 'dragon' }
    expect(gearBonus(equippedKeys(settings, owned))).toEqual({ strength: 4, focus: 0, resolve: 4 }) // dragon armor not owned -> starter
    expect(effectiveKey('armor', 'dragon', owned)).toBe('cloth')
    const h = heroStats([ses('a', t, 60)], { focusMinutes: 60 }, 2, equippedKeys(settings, owned))
    expect(h.base).toEqual({ strength: 2, focus: 2, resolve: 3 })
    expect(h.total).toEqual({ strength: 6, focus: 2, resolve: 7 })
  })
})

const ROAD = journeyGold(200) // landmark bounties paid by the Long Road

describe('buying gear', () => {
  it('costs gold, not XP, and the level and XP stay put', () => {
    give(8) // 200 XP and 200 gold, plus the journey bounties for 200 minutes on the road
    const before = gameFor(s())
    expect(before.gold.spendable).toBe(200 + ROAD)
    expect(s().buyUnlock('weapon-iron')).toBe(true)
    const after = gameFor(s())
    expect(after.gold.spendable).toBe(50 + ROAD); expect(after.spendable).toBe(before.spendable) // XP balance untouched
    expect(after.xp.total).toBe(before.xp.total); expect(after.level.level).toBe(before.level.level)
    expect(s().dirty['unlock:weapon-iron']).toBe(true)
  })
  it('refuses when gold is short even if XP would cover it, and records nothing', () => {
    give(8)
    expect(s().buyUnlock('shield-dragon')).toBe(false) // 1500 gold
    expect(s().buyUnlock('sound-chime')).toBe(true) // 100 XP, paid from the XP wallet
    expect(gameFor(s()).gold.spendable).toBe(200 + ROAD) // gold untouched by an XP purchase
    expect(s().unlocks).toHaveLength(1)
  })
  it('equips only owned gear, stores it as a synced preference, and the hero changes', () => {
    give(8)
    s().equip('weapon', 'iron'); expect(s().settings.weapon).toBe('wooden') // not owned yet
    s().buyUnlock('weapon-iron'); s().equip('weapon', 'iron')
    expect(s().settings.weapon).toBe('iron')
    expect(serialize(s(), 'prefs:main')!.data).toMatchObject({ weapon: 'iron', shield: 'wooden', armor: 'cloth', costume: 'none' })
    expect(gameFor(s()).hero.bonus.strength).toBe(2)
    s().equip('weapon', 'wooden'); expect(gameFor(s()).hero.bonus.strength).toBe(0)
  })
  it('two devices that overspend the same gold never go negative', () => {
    give(8); const sessions = s().sessions // 200 gold: each device alone can afford 150 or more
    s().buyUnlock('weapon-iron'); const a = serialize(s(), 'unlock:weapon-iron')!
    s().resetData(); useStore.setState({ sessions }); s().buyUnlock('shield-iron')
    s().applyRemote([a], 1)
    expect(s().unlocks).toHaveLength(2)
    expect(gameFor(s()).gold.spendable).toBe(0)
  })
})
