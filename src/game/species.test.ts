import { describe, expect, it } from 'vitest'
import type { Session } from '../types'
import { treeFor } from './forest'
import { layoutForest } from './forest3d/layout'
import { SPECIES, speciesFor, speciesOfTier, type Grown } from './species'

const TIERS: Grown[] = ['pine', 'oak', 'palm']
const ses = (id: string, min: number): Session => ({ id, taskId: null, startedAt: 1, durationMs: min * 60_000, status: 'completed', updatedAt: 0 })

describe('species', () => {
  it('every size class has the classic tree first and at least two others', () => {
    expect(speciesOfTier('pine')[0].id).toBe('pine'); expect(speciesOfTier('oak')[0].id).toBe('oak'); expect(speciesOfTier('palm')[0].id).toBe('palm')
    for (const t of TIERS) expect(speciesOfTier(t).length).toBeGreaterThanOrEqual(3)
    expect(new Set(SPECIES.map((s) => s.id)).size).toBe(SPECIES.length)
  })
  it('a session keeps its species forever (deterministic from its id)', () => {
    for (const t of TIERS) expect(speciesFor(t, 'abc-123').id).toBe(speciesFor(t, 'abc-123').id)
  })
  it('stays inside its size class and uses every species, with the classic one about half the time', () => {
    for (const t of TIERS) {
      const counts = new Map<string, number>()
      for (let i = 0; i < 3000; i++) { const sp = speciesFor(t, `s${i}`); expect(sp.tier).toBe(t); counts.set(sp.id, (counts.get(sp.id) ?? 0) + 1) }
      expect(counts.size).toBe(speciesOfTier(t).length)
      expect(counts.get(speciesOfTier(t)[0].id)! / 3000).toBeGreaterThan(0.45); expect(counts.get(speciesOfTier(t)[0].id)! / 3000).toBeLessThan(0.55)
    }
  })
  it('treeFor: length picks the class, id picks the species; sprouts and withered trees have none', () => {
    expect(speciesOfTier('pine').map((s) => s.id)).toContain(treeFor(ses('a', 20)).species)
    expect(speciesOfTier('oak').map((s) => s.id)).toContain(treeFor(ses('a', 40)).species)
    expect(speciesOfTier('palm').map((s) => s.id)).toContain(treeFor(ses('a', 90)).species)
    expect(treeFor(ses('a', 5)).species).toBe('sprout'); expect(treeFor({ ...ses('a', 30), status: 'abandoned' }).species).toBe('withered')
  })
  it('the default set names the species; themed sets keep their own names', () => {
    const id = Array.from({ length: 50 }, (_, i) => `x${i}`).find((i) => treeFor(ses(i, 40)).species === 'birch')!
    expect(treeFor(ses(id, 40)).label).toBe('Birch'); expect(treeFor(ses(id, 40), 'blossom').label).toBe('Cherry blossom')
  })
  it('redwoods are drawn smaller than an oak-sized palm so they fit the scene', () => {
    const p = (species: string) => layoutForest([{ id: 'same', kind: 'palm', species, minutes: 90, startedAt: 1, day: 'd', title: '' }])[0].scale
    expect(p('redwood')).toBeLessThan(p('palm'))
  })
})
