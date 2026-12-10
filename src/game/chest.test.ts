import { describe, expect, it } from 'vitest'
import type { Session } from '../types'
import { addDays } from '../time'
import { CHEST, chestLoot, chestReport } from './chest'
import { computeProgress } from './quests'
import { goldEarned } from './hero'

const MIN = 60_000
let n = 0
const ses = (iso: string, o: Partial<Session> = {}): Session => ({ id: `c${n++}`, taskId: null, startedAt: Date.parse(iso), durationMs: 25 * MIN, status: 'completed', updatedAt: 0, ...o })

describe('daily treasure chest', () => {
  it('loot is decided by the date alone: same every time, different across days', () => {
    expect(chestLoot('2026-12-10')).toEqual(chestLoot('2026-12-10'))
    const golds = new Set(Array.from({ length: 30 }, (_, i) => chestLoot(addDays('2026-01-01', i)).gold))
    expect(golds.size).toBeGreaterThan(10)
  })
  it('rarities follow their odds over a long run, and gold stays in each band', () => {
    const count: Record<string, number> = {}
    for (let i = 0; i < 4000; i++) {
      const l = chestLoot(addDays('2020-01-01', i)); count[l.rarity] = (count[l.rarity] ?? 0) + 1
      const [lo, hi] = { common: [12, 25], rare: [30, 50], epic: [60, 90], legendary: [150, 200] }[l.rarity]
      expect(l.gold).toBeGreaterThanOrEqual(lo); expect(l.gold).toBeLessThanOrEqual(hi); expect(l.line.length).toBeGreaterThan(5)
    }
    expect(count.common / 4000).toBeCloseTo(0.58, 1); expect(count.legendary / 4000).toBeGreaterThan(0.02); expect(count.legendary / 4000).toBeLessThan(0.07)
  })
  it(`unlocks after ${CHEST.sessions} finished sessions; abandoned and deleted ones do not count`, () => {
    const one = chestReport([ses('2026-12-10T08:00:00Z'), ses('2026-12-10T09:00:00Z', { status: 'abandoned' }), ses('2026-12-10T10:00:00Z', { deleted: true })], 'UTC', '2026-12-10')
    expect([one.today.earned, one.today.left, one.gold]).toEqual([false, 1, 0])
    const two = chestReport([ses('2026-12-10T08:00:00Z'), ses('2026-12-10T09:00:00Z')], 'UTC', '2026-12-10')
    expect([two.today.earned, two.count, two.gold]).toEqual([true, 1, chestLoot('2026-12-10').gold])
  })
  it('one chest per day, however many sessions; the gold reaches your balance', () => {
    const s = [...Array.from({ length: 6 }, (_, i) => ses(`2026-12-09T0${i}:00:00Z`)), ses('2026-12-10T08:00:00Z'), ses('2026-12-10T09:00:00Z')]
    const r = chestReport(s, 'UTC', '2026-12-10')
    expect(r.count).toBe(2); expect(r.gold).toBe(chestLoot('2026-12-09').gold + chestLoot('2026-12-10').gold)
    const p = computeProgress({ sessions: s, tasks: [], projects: [] }, 'UTC', undefined, '2026-12-10')
    expect(p.chestGold).toBe(r.gold)
    expect(goldEarned(p) - goldEarned({ ...p, chestGold: 0 })).toBe(r.gold)
  })
})
