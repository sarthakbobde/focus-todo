import { describe, expect, it } from 'vitest'
import { LANDMARKS, ROAD_LENGTH, WAYPOINTS, journeyAt, newlyReached, trail } from './journey'

describe('the long road', () => {
  it('waypoints climb in minutes and every landmark sits on the road at its own minute', () => {
    for (let i = 1; i < WAYPOINTS.length; i++) expect(WAYPOINTS[i].m).toBeGreaterThan(WAYPOINTS[i - 1].m)
    for (const l of LANDMARKS.slice(0, -1)) { const s = journeyAt(l.m); expect([Math.round(s.x), Math.round(s.y)]).toEqual([l.x, l.y]) }
  })
  it('reaching the Moon Gate starts lap 2 at home', () => expect([journeyAt(ROAD_LENGTH).lap, journeyAt(ROAD_LENGTH).at.id]).toEqual([2, 'village']))
  it('a brand-new hero is at home with the woods ahead', () => {
    const s = journeyAt(0)
    expect([s.at.id, s.next?.id, s.toNext, s.lap]).toEqual(['village', 'woods', 60, 1])
  })
  it('walks in between, and says how far the next stop is', () => {
    const s = journeyAt(100)
    expect([s.at.id, s.next?.id, s.toNext]).toEqual(['woods', 'lake', 80])
    expect(s.legPct).toBeCloseTo(33.3, 0)
    expect(s.reached.map((l) => l.id)).toEqual(['village', 'woods'])
  })
  it('moves smoothly: a minute never jumps far on the map', () => {
    for (let m = 0; m < ROAD_LENGTH - 1; m += 1) { const a = journeyAt(m), b = journeyAt(m + 1); expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThan(6) }
  })
  it('after the Moon Gate the road starts again', () => {
    const s = journeyAt(ROAD_LENGTH + 70)
    expect([s.lap, s.at.id, s.next?.id]).toEqual([2, 'woods', 'lake'])
  })
  it('the trail ends where you stand, and a visit lists the chapters it unlocks', () => {
    const t = trail(0, 200), s = journeyAt(200)
    expect(t[t.length - 1]).toEqual([s.x, s.y]); expect(t[0]).toEqual([LANDMARKS[0].x, LANDMARKS[0].y])
    expect(newlyReached(50, 400).map((l) => l.id)).toEqual(['woods', 'lake', 'mill'])
    expect(newlyReached(0, 10)).toEqual([]); expect(newlyReached(300, 300)).toEqual([])
    expect(newlyReached(ROAD_LENGTH - 10, ROAD_LENGTH + 70).map((l) => l.id)).toEqual(['gate', 'village', 'woods'])
  })
})

import { journeyGold, relicsFound } from './journey'
describe('journeyGold', () => {
  it('pays each landmark bounty once per lap, nothing at home', () => {
    expect(journeyGold(0)).toBe(0)
    expect(journeyGold(59)).toBe(0)
    expect(journeyGold(60)).toBe(100)
    expect(journeyGold(615)).toBe(100 + 200 + 300 + 400)
    expect(journeyGold(5000)).toBe(8450)
    expect(journeyGold(5060)).toBe(8450 + 100)
  })
  it('relics: one per landmark, kept forever, never doubled on lap 2', () => {
    expect(relicsFound(59).found).toEqual([])
    expect(relicsFound(60).bonus).toEqual({ strength: 0, focus: 1, resolve: 0 })
    const all = relicsFound(5000), again = relicsFound(12000)
    expect(all.found).toHaveLength(10); expect(again.bonus).toEqual(all.bonus)
    expect(all.bonus).toEqual({ strength: 17, focus: 15, resolve: 15 })
  })
})
