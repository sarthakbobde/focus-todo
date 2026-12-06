import { describe, expect, it } from 'vitest'
import { GEAR } from './gear'
import { H, STANCES, W, heroPixels, stanceOf } from './pixelHero'
import { DEFAULT_KEY, type Category } from './unlocks'

const START = { ...DEFAULT_KEY } as Record<Category, string>
const sig = (e: Record<Category, string>, stance?: string) => JSON.stringify(heroPixels(e, stance).rects)

describe('pixel hero', () => {
  it('is deterministic and draws a real picture', () => {
    expect(sig(START)).toBe(sig({ ...START }))
    const px = heroPixels(START)
    expect(px.w).toBe(W); expect(px.h).toBe(H)
    expect(px.rects.reduce((a, r) => a + r.w * r.h, 0)).toBeGreaterThan(400)
    expect(px.rects.every((r) => r.x >= 0 && r.y >= 0 && r.x + r.w <= W && r.y + r.h <= H && r.fill)).toBe(true)
  })
  it('every piece of gear has its own art: swapping it in changes the picture', () => {
    for (const item of GEAR.filter((i) => i.cost > 0)) {
      const e = { ...START, [item.category]: item.key }
      expect(sig(e), `${item.id} looks the same as the starter piece`).not.toBe(sig(START))
    }
  })
  it('no two pieces in a slot look identical', () => {
    for (const slot of ['weapon', 'shield', 'armor', 'costume'] as const) {
      const looks = GEAR.filter((i) => i.category === slot).map((i) => sig({ ...START, [slot]: i.key }))
      expect(new Set(looks).size, slot).toBe(looks.length)
    }
  })
  it('stays clear of the canvas edge, so nothing is ever clipped', () => {
    const everything = { ...START, weapon: 'trident', shield: 'dragon', armor: 'dragon', costume: 'top' } as Record<Category, string>
    for (const e of [START, everything, { ...START, weapon: 'bow', costume: 'crown' }, { ...START, weapon: 'axe', costume: 'helmet', armor: 'plate' }]) {
      for (const r of heroPixels(e).rects) expect(r.x > 0 && r.y > 0 && r.x + r.w < W && r.y < H - 1, JSON.stringify(r)).toBe(true)
    }
  })
  it('an unknown key falls back to the starter piece instead of crashing', () => {
    expect(sig({ ...START, weapon: 'nope', costume: 'nope', armor: 'nope', shield: 'nope' })).toBe(sig(START))
  })

  it('each stance poses the same gear differently, and an unknown stance is the default one', () => {
    const looks = STANCES.map((st) => sig(START, st.id))
    expect(new Set(looks).size).toBe(STANCES.length)
    expect(sig(START, 'nope')).toBe(sig(START, 'ready')); expect(sig(START)).toBe(sig(START, 'ready'))
    expect(stanceOf('attack')).toBe('attack'); expect(stanceOf('nope')).toBe('ready')
  })
  it('no weapon is clipped by the canvas edge in any stance', () => {
    for (const weapon of ['wooden', 'iron', 'bow', 'axe', 'wand', 'trident']) for (const st of STANCES) {
      const e = { ...START, weapon, shield: 'dragon', armor: 'dragon', costume: 'top' } as Record<Category, string>
      for (const r of heroPixels(e, st.id).rects) expect(r.x > 0 && r.y > 0 && r.x + r.w < W && r.y < H - 1, `${weapon}/${st.id} ${JSON.stringify(r)}`).toBe(true)
    }
  })
})

describe('faces', () => {
  const eq = { weapon: 'wooden', shield: 'wooden', armor: 'cloth', costume: 'none' } as Record<Category, string>
  it('every face draws something different, unknown faces fall back to the default, and the default is calm', async () => {
    const { FACE_LIST, DEFAULT_FACE, faceOf, heroPixels } = await import('./pixelHero')
    const sig = (f?: string) => JSON.stringify(heroPixels(eq, 'ready', f).rects)
    expect(DEFAULT_FACE).toBe('calm'); expect(faceOf('nope')).toBe('calm'); expect(faceOf(undefined)).toBe('calm'); expect(sig('nope')).toBe(sig('calm')); expect(sig()).toBe(sig('calm'))
    expect(new Set(FACE_LIST.map((f) => sig(f.id))).size).toBe(FACE_LIST.length)
  })
})
