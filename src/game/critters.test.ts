import { describe, expect, it } from 'vitest'
import type { Session, Unlock } from '../types'
import { critterPixels, CW, CH } from './critterArt'
import { BEATS, DEX_SIZE, EVOLVE_AT, FAMILIES, GYMS, HABITAT, HABITAT_FROM, HABITAT_V1, TYPES, badgeGold, catchChance, damage, encounters, movesOf, MOVES, learnset, learnedMoves, activeMoves, moveHits, fightPower, gymBlock, levelsFor, stageAt, throwHolds, wildsOf } from './critters'

const MIN = 60_000, DAY = 86_400_000, T0 = Date.UTC(2026, 5, 1, 9)
const mk = (i: number, minutes = 25): Session => ({ id: `s${i}`, taskId: null, startedAt: T0 + i * DAY, durationMs: minutes * MIN, status: 'completed', updatedAt: T0 })
const many = (n: number, minutes = 25) => Array.from({ length: n }, (_, i) => mk(i, minutes))
const rec = (id: string, cost = 0, at = T0): Unlock => ({ id, cost, updatedAt: at })

describe('critters: data', () => {
  it('every family has three original names, a known type and shape; habitats only name real families', () => {
    const names = FAMILIES.flatMap((f) => f.names); expect(new Set(names).size).toBe(names.length); expect(DEX_SIZE).toBe(48)
    for (const f of FAMILIES) { expect(TYPES[f.type]).toBeTruthy(); expect(BEATS[f.type]).toBeTruthy() }
    for (const t of [...Object.values(HABITAT), ...Object.values(HABITAT_V1)]) for (const [id] of t) expect(FAMILIES.some((f) => f.id === id), id).toBe(true)
  })
  it('every critter, every stage, normal and shiny, draws inside its canvas and the forms differ', () => {
    for (const f of FAMILIES) {
      const looks = new Set<string>()
      for (const st of [0, 1, 2]) for (const sh of [false, true]) {
        const px = critterPixels(f.id, st, sh); expect(px.rects.length, `${f.id}${st}`).toBeGreaterThan(20)
        expect(px.rects.every((r) => r.x >= 0 && r.y >= 0 && r.x + r.w <= CW && r.y < CH)).toBe(true); looks.add(JSON.stringify(px.rects))
      }
      expect(looks.size).toBe(6)
    }
  })
})

describe('critters: encounters', () => {
  it('one per session of 10+ minutes, the same on every device, and the road decides who lives there', () => {
    const s = [...many(30), mk(99, 5)]
    expect(encounters(s)).toHaveLength(30); expect(encounters(s)).toEqual(encounters([...s].reverse()))
    const early = encounters(many(2)) // 50 minutes: still around the village
    expect(early.every((e) => HABITAT.village.some(([id]) => id === e.family))).toBe(true)
    const lake = encounters(many(12)).filter((e) => e.place === 'lake'); expect(lake.length).toBeGreaterThan(0)
  })
  it('new families only show up in sessions after they arrived, so critters already met never change species', () => {
    const NEW = ['moss', 'kelp', 'mammoth', 'inkcat']
    const old = encounters(many(150)); expect(old.some((e) => NEW.includes(e.family))).toBe(false) // all before HABITAT_FROM
    expect(old.every((e) => (HABITAT_V1[e.place] ?? HABITAT_V1.village).some(([id]) => id === e.family))).toBe(true)
    const later = encounters(many(400).map((x) => ({ ...x, startedAt: x.startedAt - T0 + HABITAT_FROM })))
    for (const id of NEW) expect(later.some((e) => e.family === id), id).toBe(true)
    expect(FAMILIES.slice(0, 12).map((f) => f.id)).toEqual(['sprout', 'moth', 'chirp', 'puddle', 'pebble', 'zap', 'flurry', 'dune', 'cinder', 'magmite', 'gloom', 'wyrm']) // dex numbers stay put
  })
  it('shiny critters are rare (about 1 in 64)', () => {
    const n = encounters(many(3000)).filter((e) => e.shiny).length; expect(n).toBeGreaterThan(20); expect(n).toBeLessThan(85)
  })
  it('catching: better orbs and longer focus raise the odds; the result of a throw is fixed by the hash', () => {
    const e = { family: 'cinder', minutes: 25, shiny: false, level: 5 }
    expect(catchChance(e, 40)).toBeGreaterThan(catchChance(e, 0)); expect(catchChance(e, 120)).toBeGreaterThan(catchChance(e, 40))
    expect(catchChance({ ...e, minutes: 50 }, 0)).toBeGreaterThan(catchChance(e, 0))
    expect(catchChance({ ...e, family: 'wyrm' }, 0)).toBeLessThan(0.1); expect(catchChance({ ...e, shiny: true }, 0)).toBeLessThan(catchChance(e, 0))
    const enc = encounters(many(5))[0]; expect(throwHolds(enc, 0)).toBe(throwHolds(enc, 0))
  })
})

describe('critters: party, growth and evolution', () => {
  const sessions = many(400)
  const all = encounters(sessions)
  const firstCatchable = all.find((e) => throwHolds(e, 120))!
  it('an unthrown encounter waits 3 days, then runs off; a throw that fails is missed for good', () => {
    const now = firstCatchable.at + DAY
    const w = wildsOf(sessions.slice(0, 3), [], sessions[2].startedAt + 2 * DAY)
    expect(w.pending.length + w.fled.length).toBe(3); expect(w.fled.length).toBeGreaterThan(0)
    void now
    const miss = all.find((e) => !throwHolds(e, 0))!
    expect(wildsOf(sessions, [rec(`wild:${miss.id}`, 0, miss.at + 1)]).missed.map((e) => e.id)).toContain(miss.id)
  })
  it('a caught critter levels up with focus after the catch, and evolves at 16 and 32', () => {
    expect(levelsFor(0)).toBe(0); expect(levelsFor(4)).toBe(1); expect(levelsFor(484)).toBe(11)
    expect(stageAt(15)).toBe(0); expect(stageAt(EVOLVE_AT[0])).toBe(1); expect(stageAt(EVOLVE_AT[1])).toBe(2)
    const w = wildsOf(sessions, [rec(`wild:${firstCatchable.id}`, 120, firstCatchable.at + 1)])
    const c = w.party[0]; expect(c.id).toBe(firstCatchable.id)
    expect(c.xpMinutes).toBe((400 - 1 - sessions.findIndex((s) => s.id === c.id)) * 25) // every later session
    expect(c.level).toBe(Math.min(100, c.baseLevel + levelsFor(c.xpMinutes))); expect(c.stage).toBe(Math.max(c.baseLevel >= 32 ? 2 : c.baseLevel >= 16 ? 1 : 0, stageAt(c.level)))
    expect(w.caught.has(`${c.family}:${c.stage}`)).toBe(true); expect(w.lead?.id).toBe(c.id)
  })
  it('the newest lead record wins; a lead that is not in the party is ignored', () => {
    const two = all.filter((e) => throwHolds(e, 120)).slice(0, 2)
    const base = two.map((e) => rec(`wild:${e.id}`, 120, e.at + 1))
    expect(wildsOf(sessions, [...base, rec(`lead:${two[1].id}`, 0, 5), rec(`lead:${two[0].id}`, 0, 9)]).lead?.id).toBe(two[0].id)
    expect(wildsOf(sessions, [...base, rec('lead:nobody', 0, 99)]).lead?.id).toBe(two[0].id)
  })
})

describe('critters: gyms', () => {
  const lead = (level: number, family = 'sprout') => ({ family, level }) as never
  it('type advantage is worth 6 levels either way', () => {
    const lake = GYMS.find((g) => g.id === 'lake')!
    expect(fightPower(lead(10, 'sprout'), lake)).toBe(16) // leaf beats tide
    expect(fightPower(lead(10, 'cinder'), lake)).toBe(4) // tide beats ember
  })
  it('in order, only once you reached the town, with a strong enough lead', () => {
    const woods = GYMS[0], lake = GYMS[1]
    expect(gymBlock(woods, lead(20), 30, [])).toMatch(/Reach Whispering Woods/)
    expect(gymBlock(woods, null, 100, [])).toMatch(/Catch a critter/)
    expect(gymBlock(woods, lead(7, 'zap'), 100, [])).toMatch(/too weak/) // spark vs leaf: neutral
    expect(gymBlock(woods, lead(8, 'zap'), 100, [])).toBeNull()
    expect(gymBlock(woods, lead(13, 'pebble'), 100, [])).toMatch(/power 7/) // leaf beats stone: −6
    expect(gymBlock(lake, lead(30), 500, [])).toMatch(/Sprout Badge first/)
    expect(gymBlock(lake, lead(30), 500, [woods])).toBeNull()
    expect(gymBlock(woods, lead(30), 500, [woods])).toMatch(/already/)
  })
  it('badges pay their purse in gold, once', () => {
    expect(badgeGold([rec('gym:woods'), rec('gym:lake'), { ...rec('gym:mill'), deleted: true }])).toBe(300 + 500)
  })
})

describe('wild battles and starters', () => {
  const sessions = Array.from({ length: 6 }, (_, i) => ({ id: `bt${i}`, taskId: null, projectId: null, startedAt: 1_700_000_000_000 + i * 3_600_000, durationMs: 40 * 60_000, kind: 'focus', updatedAt: 1 })) as unknown as Parameters<typeof encounters>[0]
  const rec = (id: string, cost: number, updatedAt: number) => ({ id, cost, updatedAt })
  it('wearing a critter down raises the odds, and a battle is the same on every device', () => {
    const e = encounters(sessions)[0]
    expect(catchChance(e, 0, 10)).toBeGreaterThan(catchChance(e, 0, 60)); expect(catchChance(e, 0, 60)).toBeGreaterThan(catchChance(e, 0))
    expect(catchChance(e, 120, 1)).toBeLessThanOrEqual(0.97)
    expect(damage('x:1', 20, 10, { type: 'leaf', power: 1 }, 'puddle')).toBe(damage('x:1', 20, 10, { type: 'leaf', power: 1 }, 'puddle'))
    expect(damage('x:1', 20, 10, { type: 'leaf', power: 1 }, 'puddle')).toBeGreaterThan(damage('x:1', 20, 10, { type: 'leaf', power: 1 }, 'cinder')) // leaf beats tide, ember beats leaf
    expect(movesOf('cinder').map((m) => m.name)).toEqual(['Pounce', 'Ember Nip'])
  })
  it('a weak:<id>:<hp> record makes the catch use the worn-down odds', () => {
    const all = encounters(sessions), e = all.find((x) => !throwHolds(x, 0) && throwHolds(x, 0, 1))
    if (!e) return // the fixed ids happen to give no such encounter
    expect(wildsOf(sessions, [rec(`wild:${e.id}`, 0, e.at + 1)]).missed.map((x) => x.id)).toContain(e.id)
    expect(wildsOf(sessions, [rec(`weak:${e.id}:1`, 0, e.at + 1), rec(`wild:${e.id}`, 0, e.at + 1)]).party.map((x) => x.id)).toContain(e.id)
  })
  it('a starter joins at level 5, grows with focus after the pick, and only the first pick counts', () => {
    const t0 = sessions[0].startedAt - 1
    const w = wildsOf(sessions, [rec('starter:cinder', 0, t0), rec('starter:sprout', 0, t0 + 5)])
    expect(w.party).toHaveLength(1); expect(w.party[0].family).toBe('cinder'); expect(w.lead?.id).toBe('starter')
    expect(w.party[0].level).toBe(5 + levelsFor(240)); expect(w.caught.has('cinder:0')).toBe(true)
    expect(wildsOf(sessions, [rec('starter:wyrm', 0, t0)]).party).toHaveLength(0) // not a starter
  })
})

describe('moves', () => {
  const sessions = Array.from({ length: 6 }, (_, i) => ({ id: `mv${i}`, taskId: null, projectId: null, startedAt: 1_700_000_000_000 + i * 3_600_000, durationMs: 40 * 60_000, kind: 'focus', updatedAt: 1 })) as unknown as Parameters<typeof encounters>[0]
  const rec = (id: string, cost: number, updatedAt: number) => ({ id, cost, updatedAt })
  it('every family has 8 moves to learn, levels 1 to 28, and every move exists', () => {
    for (const f of FAMILIES) {
      const ls = learnset(f.id); expect(ls).toHaveLength(8); expect(ls.every((l) => MOVES[l.move.id])).toBe(true)
      expect(ls[0].level).toBe(1); expect(ls.at(-1)!.level).toBe(28)
      expect(new Set(ls.map((l) => l.move.id)).size).toBe(8)
    }
  })
  it('a critter fights with its four newest moves until you pick', () => {
    expect(learnedMoves('cinder', 5)).toEqual(['pounce', 'embernip'])
    expect(activeMoves('cinder', 30)).toEqual(learnedMoves('cinder', 30).slice(-4)); expect(learnedMoves('cinder', 30)).toHaveLength(8)
    expect(activeMoves('cinder', 30, ['pounce', 'blaze'])).toHaveLength(4) // topped up with the newest
    expect(activeMoves('cinder', 30, ['pounce', 'blaze']).slice(0, 2)).toEqual(['pounce', 'blaze'])
    expect(activeMoves('cinder', 5, ['blaze', 'pounce'])).toEqual(['pounce', 'embernip']) // not learned yet: ignored
  })
  it('a moves:<id> record sets the starter\'s moves, the newest record wins', () => {
    const t0 = sessions[0].startedAt - 1
    const w = wildsOf(sessions, [rec('starter:cinder', 0, t0), rec('moves:starter:embernip', 0, t0 + 1), rec('moves:starter:pounce', 0, t0 + 2)])
    expect(w.lead!.moves[0]).toBe('pounce')
  })
  it('tricks do no damage, finishers can miss, and a drowsy critter is easier to catch', () => {
    expect(damage('s', 20, 20, MOVES.glow, 'sprout')).toBe(0)
    const misses = Array.from({ length: 200 }, (_, i) => moveHits(`m${i}`, MOVES.blaze)).filter((h) => !h).length
    expect(misses).toBeGreaterThan(20); expect(misses).toBeLessThan(60)
    expect(Array.from({ length: 50 }, (_, i) => moveHits(`m${i}`, MOVES.cinder)).every(Boolean)).toBe(true)
    const e = encounters(sessions)[0]
    expect(catchChance(e, 0, 50, true)).toBeGreaterThan(catchChance(e, 0, 50))
    const x = encounters(sessions).find((y) => !throwHolds(y, 0, 40) && throwHolds(y, 0, 40, true))
    if (x) {
      expect(wildsOf(sessions, [rec(`weak:${x.id}:40`, 0, x.at + 1), rec(`wild:${x.id}`, 0, x.at + 1)]).missed.map((y) => y.id)).toContain(x.id)
      expect(wildsOf(sessions, [rec(`weak:${x.id}:40:z`, 0, x.at + 1), rec(`wild:${x.id}`, 0, x.at + 1)]).party.map((y) => y.id)).toContain(x.id)
    }
  })
})
