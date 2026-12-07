import { describe, expect, it } from 'vitest'
import { logTreeSet, treeSetAt } from './trees'
describe('tree set history', () => {
  it('without a log every tree wears the current set', () => { expect(treeSetAt('autumn', undefined, 5)).toBe('autumn') })
  it('trees planted before a switch keep the old set', () => {
    const log = logTreeSet(undefined, 'default', 'autumn', 1000)
    expect(treeSetAt('autumn', log, 500)).toBe('default'); expect(treeSetAt('autumn', log, 1000)).toBe('autumn'); expect(treeSetAt('autumn', log, 2000)).toBe('autumn')
    const log2 = logTreeSet(log, 'autumn', 'blossom', 3000)
    expect(treeSetAt('blossom', log2, 2000)).toBe('autumn'); expect(treeSetAt('blossom', log2, 3500)).toBe('blossom'); expect(treeSetAt('blossom', log2, 10)).toBe('default')
  })
})

import { seedTreeLog } from './trees'
import { speciesInSet } from './species'
describe('themed packs', () => {
  it('each pack grows its own species, deterministically, and default is unchanged', () => {
    const seen = (set: string) => new Set(Array.from({ length: 200 }, (_, i) => speciesInSet('oak', `s${i}`, set).id))
    expect([...seen('blossom')].sort()).toEqual(['birch', 'cherry', 'willow']); expect(seen('autumn').has('maple')).toBe(true); expect(seen('orchard').has('acacia')).toBe(true)
    expect(speciesInSet('oak', 's1', 'autumn')).toBe(speciesInSet('oak', 's1', 'autumn'))
    expect(speciesInSet('pine', 's1', 'default').id).toBe(speciesInSet('pine', 's1').id)
  })
  it('a set bought before histories existed only dresses trees planted after the purchase', () => {
    expect(treeSetAt('autumn', undefined, 500, 1000)).toBe('default'); expect(treeSetAt('autumn', undefined, 1500, 1000)).toBe('autumn')
    expect(seedTreeLog('autumn', [{ id: 'trees-autumn', updatedAt: 1000 }])).toBe('0:default,1000:autumn'); expect(seedTreeLog('default', [])).toBeUndefined()
  })
})
