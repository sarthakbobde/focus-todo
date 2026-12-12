import { describe, expect, it } from 'vitest'
import { sfxTones } from '../sound'
import { LANES, RANGED, formation, partnerSlot, sfxFor, supporterFor } from './arena'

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

describe('arena lanes: nobody stands on anybody else', () => {
  const pet = { species: 'dragon', potion: 'frost' }, mount = { species: 'dragon', potion: 'ruby' }
  it('companions and the partner share the front lane side by side, left of the hero, and push the army to the back', () => {
    for (const c of [{}, { pet }, { mount }, { pet, mount }]) {
      const f = formation({ knight: 1, squire: 2, archer: 2, mage: 1 }, c, true), p = partnerSlot(c)
      const front = [...f.filter((x) => x.pet).map((x) => [x.x, x.x + x.w!]), [p.x, p.x + p.w]].sort((a, b) => a[0] - b[0])
      for (let i = 1; i < front.length; i++) expect(front[i][0], JSON.stringify(c)).toBeGreaterThanOrEqual(front[i - 1][1] - 4) // sprites have margins: a small touch is fine
      expect(p.x + p.w, 'the partner stops before the hero').toBeLessThanOrEqual(36)
      expect(f.filter((x) => !x.pet).every((x) => x.back && x.bottom >= LANES.back.bottom - 4 && x.x >= 0)).toBe(true)
    }
  })
  it('a full army of 12 still fits on the back lane, and an army alone stands on the ground as before', () => {
    const f = formation({ knight: 3, squire: 3, archer: 3, mage: 3 }, {}, true); expect(f.every((x) => x.x >= 0 && x.x <= 30)).toBe(true)
    expect(formation({ squire: 3 }).every((x) => !x.back && x.bottom < 30)).toBe(true)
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

import { ENEMIES, enemyForDay, hordeForDay, isBossDay } from './enemies'
describe('the enemy escort and your pets', () => {
  it('has 2 minions on a normal day and 4 around a boss, from the date alone, never the leader itself', () => {
    for (let i = 0; i < 28; i++) {
      const d = new Date(Date.UTC(2026, 5, 1 + i)).toISOString().slice(0, 10), h = hordeForDay(d)
      expect(h).toHaveLength(isBossDay(d) ? 4 : 2); expect(h).toEqual(hordeForDay(d))
      for (const m of h) { expect(m.boss).toBe(false); expect(m.id).not.toBe(enemyForDay(d).id); expect(ENEMIES).toContain(m) }
    }
  })
  it('puts your chosen mount and pet in front of the army and lets them take turns striking', () => {
    const f = formation({ squire: 1 }, { mount: { species: 'wolf', potion: 'red' }, pet: { species: 'fox', potion: 'base' } })
    expect(f.map((x) => x.type)).toEqual(['squire', 'mount', 'pet']); expect(f[1].pet?.mount).toBe(true); expect(f[2].pet?.mount).toBe(false); expect(f[1].row).toBe(-1)
    expect(formation({}, { pet: null, mount: null })).toEqual([])
    expect([0, 1, 2, 3].map((n) => supporterFor(f, n)!.type)).toEqual(['squire', 'mount', 'pet', 'squire'])
  })
})
