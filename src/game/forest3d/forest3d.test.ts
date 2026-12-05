import { describe, expect, it } from 'vitest'
import { CLEARANCE, floraCount, rng, scatterFlora } from './flora'
import { MAX_TREES, SPACING, forestRadius, hash01, layoutForest, recentTrees, scaleFor, type TreeInfo } from './layout'

const tree = (i: number, o: Partial<TreeInfo> = {}): TreeInfo => ({ id: `t${i}`, kind: 'pine', species: 'pine', minutes: 25, startedAt: 1_000 + i, day: '2026-05-11', title: 'x', ...o })
const trees = (n: number) => Array.from({ length: n }, (_, i) => tree(i))
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)

describe('hash01', () => {
  it('is deterministic, in [0,1), and spreads values', () => {
    expect(hash01('abc')).toBe(hash01('abc')); expect(hash01('abc')).not.toBe(hash01('abd'))
    const v = Array.from({ length: 2000 }, (_, i) => hash01(`id-${i}`))
    expect(v.every((x) => x >= 0 && x < 1)).toBe(true)
    const mean = v.reduce((a, b) => a + b, 0) / v.length
    expect(mean).toBeGreaterThan(0.45); expect(mean).toBeLessThan(0.55)
  })
})

describe('layoutForest', () => {
  it('is deterministic and independent of input order', () => {
    const a = layoutForest(trees(40)), b = layoutForest([...trees(40)].reverse())
    expect(b.map((p) => [p.id, p.x, p.z])).toEqual(a.map((p) => [p.id, p.x, p.z]))
    expect(layoutForest(trees(40))).toEqual(a)
  })
  it('places the oldest tree at the centre and the newest on the rim (the forest grows outward)', () => {
    const p = layoutForest(trees(200)), r = (t: { x: number; z: number }) => Math.hypot(t.x, t.z)
    expect(r(p[0])).toBeLessThan(SPACING * 1.2)
    expect(r(p[199])).toBeGreaterThan(r(p[100])); expect(r(p[100])).toBeGreaterThan(r(p[10]))
    expect(p.map((t) => t.index)).toEqual(Array.from({ length: 200 }, (_, i) => i))
  })
  it('never stacks trees on top of each other, even with hundreds', () => {
    const p = layoutForest(trees(600)); let min = Infinity
    for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) min = Math.min(min, dist(p[i], p[j]))
    expect(min).toBeGreaterThan(SPACING * 0.45)
  })
  it('stays inside the radius it reports', () => {
    for (const n of [1, 10, 100, 600]) { const p = layoutForest(trees(n)); expect(Math.max(...p.map((t) => Math.hypot(t.x, t.z)))).toBeLessThan(forestRadius(n)) }
  })
  it('handles an empty history', () => expect(layoutForest([])).toEqual([]))
  it('longer sessions grow bigger trees, within sensible bounds', () => {
    expect(scaleFor('pine', 15)).toBeLessThan(scaleFor('pine', 29)); expect(scaleFor('oak', 30)).toBeLessThan(scaleFor('oak', 59))
    expect(scaleFor('palm', 60)).toBeLessThan(scaleFor('palm', 120)); expect(scaleFor('palm', 9999)).toBeLessThanOrEqual(1.5)
    for (const k of ['sprout', 'pine', 'oak', 'palm', 'withered'] as const) for (const m of [0, 5, 25, 90, 500]) { const s = scaleFor(k, m); expect(s).toBeGreaterThan(0.5); expect(s).toBeLessThan(1.6) }
  })
  it('a tree keeps its own orientation and size no matter what else is in the forest', () => {
    const solo = layoutForest([tree(5)])[0], inForest = layoutForest(trees(30)).find((t) => t.id === 't5')!
    expect([inForest.rot, inForest.scale]).toEqual([solo.rot, solo.scale])
  })
})

describe('recentTrees', () => {
  it('keeps the newest N, oldest first, and leaves short histories alone', () => {
    const r = recentTrees(trees(MAX_TREES + 50)); expect(r).toHaveLength(MAX_TREES); expect(r[0].id).toBe('t50'); expect(r.at(-1)!.id).toBe(`t${MAX_TREES + 49}`)
    expect(recentTrees(trees(10))).toHaveLength(10)
  })
})

describe('flora', () => {
  const placed = layoutForest(trees(150)), R = forestRadius(150)
  const plants = scatterFlora(placed, R, 300)

  it('is deterministic for a seed and differs between seeds', () => {
    expect(scatterFlora(placed, R, 300)).toEqual(plants); expect(scatterFlora(placed, R, 300, 8)).not.toEqual(plants)
    const r = rng(1), r2 = rng(1); expect([r(), r(), r()]).toEqual([r2(), r2(), r2()])
  })
  it('never plants on a tree, and stays inside the meadow', () => {
    for (const p of plants) { expect(Math.hypot(p.x, p.z)).toBeLessThanOrEqual(R + 1e-6); for (const t of placed) expect(dist(p, t)).toBeGreaterThanOrEqual(CLEARANCE - 1e-9) }
  })
  it('makes the requested number when there is room, with a sensible mix', () => {
    expect(plants).toHaveLength(300)
    const c = (k: string) => plants.filter((p) => p.kind === k).length
    expect(c('grass')).toBeGreaterThan(c('flower')); expect(c('flower')).toBeGreaterThan(c('bush')); expect(c('mushroom')).toBeGreaterThan(0)
  })
  it('works with no trees at all', () => expect(scatterFlora([], 10, 50)).toHaveLength(50))
  it('a richer forest floor with level, capped', () => {
    expect(floraCount(1)).toBeLessThan(floraCount(10)); expect(floraCount(10)).toBeLessThan(floraCount(30)); expect(floraCount(9999)).toBe(420); expect(floraCount(0)).toBe(floraCount(1))
  })
})
