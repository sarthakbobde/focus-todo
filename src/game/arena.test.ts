import { describe, expect, it } from 'vitest'
import { sfxTones } from '../sound'
import { RANGED, formation, sfxFor, supporterFor } from './arena'

describe('arena formation', () => {
  it('is empty without an army and lines units up in columns of three', () => {
    expect(formation({})).toEqual([])
    const f = formation({ squire: 4, knight: 1, archer: 2, mage: 1 })
    expect(f).toHaveLength(8); expect(f[0].type).toBe('knight') // the tough ones stand in front
    expect(f.map((x) => x.row)).toEqual([0, 1, 2, 0, 1, 2, 0, 1]); expect(new Set(f.map((x) => x.key)).size).toBe(8)
    expect(f[3].x).toBeLessThan(f[0].x) // later columns stand further back
  })
  it('lets the army take turns joining the hero', () => {
    const f = formation({ squire: 2, archer: 1 })
    expect(supporterFor([], 5)).toBeNull()
    expect([0, 1, 2, 3].map((n) => supporterFor(f, n)!.key)).toEqual([f[0].key, f[1].key, f[2].key, f[0].key])
    expect(RANGED.has('archer') && RANGED.has('mage') && !RANGED.has('knight')).toBe(true)
  })
})

describe('fight sounds', () => {
  it('pick heavier sounds for big and killing blows, and add the supporter\'s own', () => {
    expect(sfxFor(10, 100, false, null)).toEqual(['slash', 'hit'])
    expect(sfxFor(25, 100, false, null)).toEqual(['slash', 'bigHit'])
    expect(sfxFor(5, 100, true, null)).toEqual(['slash', 'bigHit', 'victory'])
    const f = formation({ archer: 1, mage: 1 })
    expect(sfxFor(10, 100, false, f[0])).toContain('arrow'); expect(sfxFor(10, 100, false, f[1])).toContain('magic')
  })
  it('every effect is a valid, audible, bounded set of tones', () => {
    for (const k of ['slash', 'hit', 'bigHit', 'arrow', 'magic', 'victory', 'boss'] as const) {
      const t = sfxTones(k); expect(t.length, k).toBeGreaterThan(0)
      for (const n of t) { expect(n.from, k).toBeGreaterThan(0); expect(n.to, k).toBeGreaterThan(0); expect(n.length).toBeGreaterThan(0); expect(n.gain).toBeGreaterThan(0); expect(n.gain).toBeLessThanOrEqual(0.4); expect(n.at + n.length).toBeLessThan(1.5) }
    }
  })
})
