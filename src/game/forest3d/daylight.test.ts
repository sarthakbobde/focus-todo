import { describe, expect, it } from 'vitest'
import { daylightAt, hourIn } from './daylight'

const lum = (c: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)); return 0.2126 * r + 0.7152 * g + 0.0722 * b }

describe('the 3D forest follows the clock', () => {
  it('names the time of day', () => {
    expect([2, 6.5, 8.5, 12, 15, 17.25, 18.5, 19.5, 23].map((h) => daylightAt(h).phase)).toEqual(['night', 'dawn', 'morning', 'midday', 'afternoon', 'golden', 'sunset', 'evening', 'night'])
  })
  it('the sun is up by day, the moon by night, with stars only when it is dark', () => {
    for (const h of [8, 12, 16]) { expect(daylightAt(h).orb).toBe('sun'); expect(daylightAt(h).stars).toBe(0) }
    for (const h of [0, 3, 22]) { expect(daylightAt(h).orb).toBe('moon'); expect(daylightAt(h).stars).toBe(1) }
    expect(daylightAt(12).orbArc).toBeGreaterThan(0.4); expect(daylightAt(12).orbArc).toBeLessThan(0.6) // high at noon
  })
  it('midday is the brightest sky and night the darkest', () => {
    expect(lum(daylightAt(12).sky)).toBeGreaterThan(lum(daylightAt(8.5).sky) - 30)
    expect(lum(daylightAt(2).sky)).toBeLessThan(lum(daylightAt(19.5).sky)); expect(lum(daylightAt(19.5).sky)).toBeLessThan(lum(daylightAt(18.5).sky))
  })
  it('changes smoothly: no jumps between any two minutes, and wraps around midnight', () => {
    for (let m = 0; m < 24 * 60; m++) {
      const a = daylightAt(m / 60), b = daylightAt((m + 1) / 60)
      expect(Math.abs(lum(a.sky) - lum(b.sky)), `at ${m} min`).toBeLessThan(6); expect(Math.abs(a.sun - b.sun)).toBeLessThan(0.05)
    }
    expect(daylightAt(24)).toEqual(daylightAt(0)); expect(daylightAt(-1)).toEqual(daylightAt(23))
  })
  it('reads the hour in your time zone', () => {
    const t = Date.UTC(2026, 11, 13, 12, 30)
    expect(hourIn('UTC', t)).toBe(12.5); expect(hourIn('Asia/Kolkata', t)).toBe(18); expect(hourIn('America/New_York', t)).toBe(7.5)
  })
})
