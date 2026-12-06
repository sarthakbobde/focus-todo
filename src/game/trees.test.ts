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
