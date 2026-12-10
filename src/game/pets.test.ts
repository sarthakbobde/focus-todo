import { describe, expect, it } from 'vitest'
import type { Session, Unlock } from '../types'
import { PETS } from './balance'
import { isBossDay } from './enemies'
import { itemPixels, petPixels } from './petArt'
import { POTIONS, SPECIES } from './petTypes'
import { companions, dropsFrom, feedBlock, feedId, hatchBlock, hatchId, petBonusOn, petKey, stableOf } from './pets'

const TZ = 'UTC', DAY = 86_400_000, T0 = Date.UTC(2026, 0, 1, 9)
const mk = (i: number, minutes = 25, extra: Partial<Session> = {}): Session => ({ id: `s${i}`, taskId: null, startedAt: T0 + i * DAY, durationMs: minutes * 60_000, status: 'completed', updatedAt: T0, ...extra })
const many = (n: number, minutes = 25) => Array.from({ length: n }, (_, i) => mk(i, minutes))
const rec = (id: string, at = T0): Unlock => ({ id, cost: 0, updatedAt: at })

describe('drops', () => {
  it('the Long Road hands over a landmark pack on arrival: Whispering Woods at 60 minutes, once per lap', () => {
    const road = (n: number) => dropsFrom(many(n), TZ).filter((x) => x.id.includes('road:'))
    expect(road(2)).toEqual([]) // 50 minutes: not there yet
    const woods = road(3) // 75 minutes: past the woods
    expect(woods.map((d) => d.kind).sort()).toEqual(['egg', 'food', 'food', 'potion'])
    expect(woods.every((d) => d.id.includes('road:1:woods'))).toBe(true)
    const lava = road(60).filter((d) => d.id.includes(':lava:')) // 1500 minutes: past Emberfall Rift
    expect(lava.find((d) => d.kind === 'egg')?.what).toBe('dragon'); expect(lava.find((d) => d.kind === 'potion')?.what).toBe('ruby')
    expect(road(210).filter((d) => d.id.includes(':woods:')).length).toBe(8) // 5250 minutes: lap 2 passes the woods again
  })
  it('are the same every time and for every device, whatever order the sessions arrive in', () => {
    const s = many(200)
    expect(dropsFrom(s, TZ)).toEqual(dropsFrom(s, TZ))
    expect(dropsFrom([...s].reverse(), TZ)).toEqual(dropsFrom(s, TZ))
  })
  it('come at about the intended rates', () => {
    const d = dropsFrom(many(1200), TZ).filter((x) => !x.id.includes('road:')), n = (k: string) => d.filter((x) => x.kind === k).length
    expect(n('egg')).toBeGreaterThan(1200 * PETS.eggChance * 0.75); expect(n('egg')).toBeLessThan(1200 * PETS.eggChance * 1.25)
    expect(n('potion')).toBeGreaterThan(1200 * PETS.potionChance * 0.7); expect(n('potion')).toBeLessThan(1200 * PETS.potionChance * 1.3)
    expect(n('food')).toBeGreaterThan(1200 * PETS.foodChance * 0.8); expect(n('food')).toBeLessThan(1200 * PETS.foodChance * 1.2)
  })
  it('are better after a long session than a short one', () => {
    expect(dropsFrom(many(800, 50), TZ).length).toBeGreaterThan(dropsFrom(many(800, 10), TZ).length * 2)
  })
  it('never come from abandoned or deleted sessions', () => {
    const s = many(300).flatMap((x, i) => [i % 2 ? { ...x, status: 'abandoned' as const } : { ...x, deleted: true }])
    expect(dropsFrom(s, TZ)).toEqual([])
  })
  it('only give dragon eggs on boss days', () => {
    const eggs = dropsFrom(many(2000), TZ).filter((d) => d.kind === 'egg' && !d.id.includes('road:')) // landmark packs are tested below
    const dragons = eggs.filter((d) => d.what === 'dragon')
    expect(dragons.length).toBeGreaterThan(0)
    expect(dragons.every((d) => isBossDay(d.day))).toBe(true)
    expect(eggs.filter((d) => d.what === 'wolf').length).toBeGreaterThan(50)
    const bossEggs = eggs.filter((d) => isBossDay(d.day)); expect(dragons.length / bossEggs.length).toBeGreaterThan(0.35); expect(dragons.length / bossEggs.length).toBeLessThan(0.65)
  })
  it('have unique ids and known contents', () => {
    const d = dropsFrom(many(500), TZ)
    expect(new Set(d.map((x) => x.id)).size).toBe(d.length)
    for (const x of d) { if (x.kind === 'egg') expect(SPECIES.some((s) => s.id === x.what)).toBe(true); if (x.kind === 'potion') expect(POTIONS.some((p) => p.id === x.what)).toBe(true) }
  })
})

// The first species/potion you could hatch from a given history, and enough food for the tests below.
const hist = many(400)
const base = stableOf(hist, [], TZ)
const sp = Object.keys(base.eggs).find((k) => base.eggs[k] > 0)!, po = Object.keys(base.potions).find((k) => base.potions[k] > 0)!

describe('hatching', () => {
  it('needs an egg and a potion you actually have', () => {
    expect(hatchBlock(base, sp, po)).toBeNull()
    expect(hatchBlock(stableOf([], [], TZ), sp, po)).toMatch(/no .* egg/)
    expect(hatchBlock({ ...base, eggs: { [sp]: 1 }, potions: {} }, sp, po)).toMatch(/no .* potion/)
    expect(hatchBlock(base, 'cat', po)).toMatch(/Unknown/)
  })
  it('makes a pet and uses up one egg and one potion', () => {
    const st = stableOf(hist, [rec(hatchId(sp, po))], TZ)
    expect(st.pets.map((p) => p.key)).toEqual([petKey(sp, po)])
    expect(st.eggs[sp]).toBe(base.eggs[sp] - 1); expect(st.potions[po]).toBe(base.potions[po] - 1)
    expect(hatchBlock(st, sp, po)).toMatch(/already have/)
  })
  it('merges when two devices hatch the same pet, and ignores junk records', () => {
    const a = rec(hatchId(sp, po), T0 + 5), b = rec(hatchId(sp, po), T0 + 9)
    expect(stableOf(hist, [a, b], TZ).pets).toHaveLength(1)
    expect(stableOf(hist, [rec('hatch:cat:base'), rec('hatch:wolf'), rec('hatch:'), { ...a, deleted: true }], TZ).pets).toHaveLength(0)
  })
})

describe('feeding and mounts', () => {
  const foods = base.drops.filter((d) => d.kind === 'food')
  const key = petKey(sp, po), hatch = rec(hatchId(sp, po))
  it('has enough food in the test history', () => expect(foods.length).toBeGreaterThan(12))
  it('turns a pet into a mount after enough food, and stops there', () => {
    const feeds = foods.slice(0, 7).map((f, i) => rec(feedId(f.id, key), T0 + 10 + i))
    const st = stableOf(hist, [hatch, ...feeds], TZ), pet = st.pets[0]
    expect(pet.feeds).toBe(PETS.feedsToMount); expect(pet.mountAt).toBe(T0 + 10 + PETS.feedsToMount - 1)
    expect(st.food).toBe(foods.length - PETS.feedsToMount) // the two extra feeds were not spent
    expect(feedBlock(st, key)).toMatch(/already a mount/)
  })
  it('lets each food be eaten once, even if two devices feed it to different pets', () => {
    const other = POTIONS.find((p) => p.id !== po)!.id
    const sp2 = Object.keys(base.eggs).find((k) => k !== sp && base.eggs[k] > 0) ?? sp
    const second = petKey(sp2, other), f = foods[0]
    const st = stableOf(hist, [hatch, rec(hatchId(sp2, other)), rec(feedId(f.id, key), T0 + 1), rec(feedId(f.id, second), T0 + 2)], TZ)
    expect(st.pets.find((p) => p.key === key)!.feeds).toBe(1); expect(st.pets.find((p) => p.key === second)!.feeds).toBe(0); expect(st.food).toBe(foods.length - 1)
  })
  it('ignores food that never dropped, and feeding a pet you have not hatched', () => {
    expect(stableOf(hist, [hatch, rec(feedId('food:nope', key))], TZ).pets[0].feeds).toBe(0)
    expect(stableOf(hist, [rec(feedId(foods[0].id, key))], TZ).food).toBe(foods.length)
    expect(feedBlock(stableOf(hist, [], TZ), key)).toMatch(/Hatch/)
    expect(feedBlock(stableOf([], [hatch], TZ), key)).toMatch(/no food|Hatch/)
  })
  it('equipped pets and mounts you do not own are ignored', () => {
    const st = stableOf(hist, [hatch], TZ)
    expect(companions(st, key, '').pet?.key).toBe(key); expect(companions(st, 'wolf:ruby', key).pet).toBeNull(); expect(companions(st, '', key).mount).toBeNull() // a pet is not a mount yet
  })
})

describe('battle bonus', () => {
  const pets = (n: number, mounted = 0) => Array.from({ length: n }, (_, i) => ({ key: `p${i}`, species: 'wolf', potion: 'base', hatchedAt: T0, feeds: i < mounted ? 5 : 0, mountAt: i < mounted ? T0 + DAY : null }))
  it('counts a pet from the day it hatched and a mount from the day it grew', () => {
    const p = pets(2, 1)
    expect(petBonusOn(p, '2025-12-31', TZ).bonus).toBe(0)
    expect(petBonusOn(p, '2026-01-01', TZ)).toMatchObject({ pets: 2, mounts: 0, bonus: 2 * PETS.petBonus })
    expect(petBonusOn(p, '2026-01-02', TZ)).toMatchObject({ pets: 1, mounts: 1, bonus: PETS.petBonus + PETS.mountBonus })
  })
  it('is capped', () => expect(petBonusOn(pets(30, 30), '2027-01-01', TZ).bonus).toBe(PETS.bonusCap))
})

describe('pixel art', () => {
  it('draws every species in every colour, as pet and as mount, inside its canvas', () => {
    for (const s of SPECIES) for (const p of POTIONS) for (const mount of [false, true]) {
      const px = petPixels(s.id, p.id, mount)
      expect(px.rects.length, `${s.id}/${p.id}`).toBeGreaterThan(25)
      expect(px.rects.every((r) => r.x > 0 && r.y > 0 && r.x + r.w < px.w && r.y + r.h < px.h), `${s.id}/${p.id}/${mount} fits`).toBe(true)
    }
  })
  it('looks different per species, per colour, and when saddled', () => {
    const j = (s: string, p: string, m = false) => JSON.stringify(petPixels(s, p, m).rects)
    expect(new Set(SPECIES.map((s) => j(s.id, 'base'))).size).toBe(SPECIES.length)
    expect(new Set(POTIONS.map((p) => j('wolf', p.id))).size).toBe(POTIONS.length)
    expect(j('wolf', 'base', true)).not.toBe(j('wolf', 'base'))
  })
  it('draws every egg, potion and treat', () => {
    for (const s of SPECIES) expect(itemPixels('egg', s.id).rects.length).toBeGreaterThan(15)
    for (const p of POTIONS) expect(itemPixels('potion', p.id).rects.length).toBeGreaterThan(10)
    expect(itemPixels('food', 'treat').rects.length).toBeGreaterThan(8)
    expect(new Set(SPECIES.map((s) => JSON.stringify(itemPixels('egg', s.id).rects))).size).toBe(SPECIES.length)
  })
})
