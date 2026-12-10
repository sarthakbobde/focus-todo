import { beforeEach, describe, expect, it, vi } from 'vitest'
import { serialize, useStore } from '../store'
import type { Session, Unlock } from '../types'
import { addDays } from '../time'
import { armyOn, armySummary, armyUnits, nextRecruit, recruitBlock } from './army'
import { ARMY } from './balance'
import { battleReport } from './battle'
import { CATALOG, itemFor, spendableGold, spentGold, spentXp } from './unlocks'
import { UNITS, maxPower, unitPixels } from './units'
import { gameFor } from './useGame'
import { journeyGold } from './journey'
// These tests are about spending rules; the Long Road's landmark rewards are tested in journey.test.ts.
vi.mock('./journey', async (orig) => ({ ...(await orig<typeof import('./journey')>()), journeyGold: () => 0, journeyXp: () => 0, relicsFound: () => ({ found: [], bonus: { strength: 0, focus: 0, resolve: 0 } }) }))

const ROAD = journeyGold(200) // 0 here: the road's payout is switched off below (tested in journey.test.ts)

const MIN = 60_000, DAY = 86_400_000
const s = () => useStore.getState()
const u = (id: string, at = 1): Unlock => ({ id, cost: CATALOG.find((i) => i.id === id)?.cost ?? 0, updatedAt: at })
const give = (n: number) => { // n 25-minute sessions on different days: 25 gold each (and no battles are won, so no loot)
  const base = new Date(Date.now() - 100 * DAY).setHours(12, 30, 0, 0) // midday: no "before 9" / "after 18" quests fire
  useStore.setState({ sessions: Array.from({ length: n }, (_, i): Session => ({ id: `x${i}`, taskId: null, startedAt: base + i * DAY, durationMs: 25 * MIN, status: 'completed', updatedAt: 1 })) })
}
const gold = () => gameFor(s()).gold.spendable
beforeEach(() => { s().resetData() })

describe('units', () => {
  it('have sensible numbers, a record for every numbered unit, and their own pixel art', () => {
    expect(UNITS.map((x) => x.id)).toEqual(['squire', 'archer', 'knight', 'mage'])
    for (const t of UNITS) {
      expect(t.power).toBeGreaterThan(0); expect(Number.isInteger(t.cost)).toBe(true)
      for (let n = 1; n <= ARMY.perType; n++) expect(itemFor('army' as never, `${t.id}-${n}`) ?? CATALOG.find((i) => i.id === `army-${t.id}-${n}`), `${t.id}-${n}`).toBeTruthy()
    }
    const power = UNITS.map((x) => x.power), cost = UNITS.map((x) => x.cost)
    expect([...power].sort((a, b) => a - b)).toEqual(power); expect([...cost].sort((a, b) => a - b)).toEqual(cost) // pricier means stronger
    const looks = new Set(UNITS.map((x) => JSON.stringify(unitPixels(x.id).rects))); expect(looks.size).toBe(UNITS.length)
    for (const t of UNITS) { const px = unitPixels(t.id); expect(px.rects.length).toBeGreaterThan(20); expect(px.rects.every((r) => r.x > 0 && r.y > 0 && r.x + r.w < px.w && r.y < px.h - 1), t.id).toBe(true) }
  })
  it('the strongest possible army is a strong edge but not a different game', () => {
    expect(maxPower()).toBeGreaterThan(0.3); expect(maxPower()).toBeLessThan(0.7)
  })
  it('army purchases cost gold, never XP', () => {
    const unlocks = [u('army-squire-1'), u('army-knight-1')]
    expect(spentGold(unlocks)).toBe(360); expect(spentXp(unlocks)).toBe(0)
    expect(spendableGold(1000, unlocks)).toBe(640)
  })
})

describe('what you own', () => {
  it('lists units oldest first, ignores deleted and unknown records, and trims to the army cap', () => {
    const many = [...UNITS.flatMap((t) => Array.from({ length: ARMY.perType }, (_, i) => u(`army-${t.id}-${i + 1}`, 10 + i)))] // 16 records
    expect(many.length).toBeGreaterThan(ARMY.total)
    const units = armyUnits([...many, { ...u('army-mage-1', 1), deleted: true }, u('nope-1')])
    expect(units).toHaveLength(ARMY.total)
    expect(units.every((x, i) => i === 0 || units[i - 1].at <= x.at)).toBe(true)
    expect(armyUnits([u('army-archer-2', 5), u('army-archer-1', 5)]).map((x) => x.id)).toEqual(['army-archer-1', 'army-archer-2']) // ties break by id, the same on every device
  })
  it('summarises counts and the damage bonus', () => {
    const sum = armySummary(armyUnits([u('army-squire-1'), u('army-squire-2'), u('army-mage-1')]))
    expect(sum.counts).toEqual({ squire: 2, archer: 0, knight: 0, mage: 1 }); expect(sum.size).toBe(3); expect(sum.bonus).toBeCloseTo(0.02 * 2 + 0.08)
  })
  it('a unit counts from the day it was recruited, not before', () => {
    const units = armyUnits([u('army-knight-1', Date.parse('2026-06-10T12:00:00Z'))])
    expect(armyOn(units, '2026-06-09', 'UTC')).toHaveLength(0); expect(armyOn(units, '2026-06-10', 'UTC')).toHaveLength(1)
    expect(armyOn(units, '2026-06-10', 'Pacific/Auckland')).toHaveLength(0) // 12:00Z is already the 11th in Auckland... so the 10th is too early
  })
})

describe('recruiting', () => {
  it('goes in order, per type, up to the caps', () => {
    const item = (id: string) => CATALOG.find((i) => i.id === id)!
    expect(recruitBlock(item('army-archer-2'), [])).toMatch(/order/); expect(recruitBlock(item('army-archer-1'), [])).toBeNull()
    expect(recruitBlock(item('army-archer-2'), [u('army-archer-1')])).toBeNull()
    expect(recruitBlock(item('army-archer-1'), Array.from({ length: ARMY.perType }, (_, i) => u(`army-archer-${i + 1}`)))).toMatch(/already have/)
    const full = [...Array.from({ length: 4 }, (_, i) => u(`army-squire-${i + 1}`)), ...Array.from({ length: 4 }, (_, i) => u(`army-archer-${i + 1}`)), u('army-knight-1'), u('army-knight-2')]
    expect(recruitBlock(item('army-knight-3'), full)).toMatch(/full/)
    expect(recruitBlock(item('weapon-iron'), [])).toBeNull() // not an army item: nothing to say
    expect(nextRecruit('squire', [])?.id).toBe('army-squire-1'); expect(nextRecruit('squire', Array.from({ length: 4 }, (_, i) => u(`army-squire-${i + 1}`)))).toBeNull()
  })
  it('costs gold, refuses when short, and records one purchase to sync', () => {
    give(2) // 50 gold (and not yet at the first landmark): a squire is 100
    expect(s().buyUnlock('army-squire-1')).toBe(false); expect(s().unlocks).toHaveLength(0)
    give(8) // 200 gold + ROAD
    expect(s().buyUnlock('army-squire-1')).toBe(true); expect(gold()).toBe(100 + ROAD)
    expect(s().dirty['unlock:army-squire-1']).toBe(true)
    expect(serialize(s(), 'unlock:army-squire-1')).toMatchObject({ kind: 'unlock', id: 'army-squire-1', data: { cost: 100 } })
    expect(s().buyUnlock('army-squire-1')).toBe(false) // already recruited
    expect(s().buyUnlock('army-squire-3')).toBe(false) // out of order
    expect(s().buyUnlock('army-squire-2')).toBe(true); expect(gold()).toBe(ROAD)
  })
  it('never spends XP or changes the level', () => {
    give(8); const before = gameFor(s())
    s().buyUnlock('army-squire-1')
    const after = gameFor(s()); expect(after.spendable).toBe(before.spendable); expect(after.level.level).toBe(before.level.level)
  })
  it('the same numbered unit recruited on two devices is ONE purchase; different ones both stay (and the balance never goes negative)', () => {
    give(8); const sessions = s().sessions // 200 gold
    s().buyUnlock('army-squire-1'); const a = serialize(s(), 'unlock:army-squire-1')!
    s().resetData(); useStore.setState({ sessions }); s().buyUnlock('army-squire-1'); s().applyRemote([a], 1)
    expect(s().unlocks).toHaveLength(1); expect(gold()).toBe(100 + ROAD)
    s().resetData(); useStore.setState({ sessions }); s().buyUnlock('army-archer-1') // 160
    s().applyRemote([a], 2) // plus the squire (100) = 260 > 200 gold
    expect(s().unlocks).toHaveLength(2); expect(gold()).toBe(0)
  })
})

describe('the army in the battle', () => {
  const FIRST = '2026-06-05', owned = (id: string, day: string): Unlock => ({ ...u(id), updatedAt: Date.parse(`${day}T12:00:00Z`) })
  const day = (n: number) => addDays(FIRST, n)
  const sessionsOn = (d: string, n: number): Session[] => Array.from({ length: n }, (_, i) => ({ id: `${d}-${i}`, taskId: null, startedAt: Date.parse(`${d}T${String(6 + i * 2).padStart(2, '0')}:00:00Z`), durationMs: 25 * MIN, status: 'completed', updatedAt: 1 }))
  const report = (unlocks: Unlock[], today = day(2)) => battleReport({ sessions: [...sessionsOn(day(0), 4), ...sessionsOn(day(1), 4), ...sessionsOn(day(2), 4)], tasks: [], projects: [] }, 'UTC', undefined, unlocks, today)

  it('adds its bonus to the damage multiplier and shows what you had', () => {
    const none = report([]).today, army = report([owned('army-knight-1', day(0)), owned('army-mage-1', day(0))]).today
    expect(army.power.army).toMatchObject({ size: 2, bonus: 0.13, counts: { knight: 1, mage: 1 } })
    expect(army.power.multiplier).toBeCloseTo(none.power.multiplier + 0.13)
    expect(none.power.army.size).toBe(0)
  })
  it('a unit fights from the day it was recruited, so buying one later never changes a past result', () => {
    const before = report([]), after = report([owned('army-knight-1', day(2)), owned('army-mage-1', day(2))])
    expect(after.history).toEqual(before.history); expect(after.today.damage).toBeGreaterThan(before.today.damage)
    const mid = report([owned('army-knight-1', day(1))]).history // recruited on day 1: day 0 is untouched, day 1 is stronger
    expect(mid[1].power.army.size).toBe(0); expect(mid[0].power.army.size).toBe(1)
  })
  it('does not change the enemy: the army is your edge, not extra difficulty', () => {
    expect(report([owned('army-mage-1', day(0))]).today.hp).toBe(report([]).today.hp)
  })
  it('more recruits than the cap never count beyond it', () => {
    const everyone = UNITS.flatMap((t) => Array.from({ length: ARMY.perType }, (_, i) => owned(`army-${t.id}-${i + 1}`, day(0))))
    const r = report(everyone).today
    expect(r.power.army.size).toBe(ARMY.total) // 16 records, only the first 10 count
    expect(r.power.army.bonus).toBeLessThanOrEqual(maxPower() + 1e-9)
  })
  it('gold from the game state is unaffected by an army existing (only purchases cost gold)', () => {
    give(8); const before = gameFor(s()).gold.earned
    s().buyUnlock('army-squire-1'); expect(gameFor(s()).gold.earned).toBe(before)
  })
})
