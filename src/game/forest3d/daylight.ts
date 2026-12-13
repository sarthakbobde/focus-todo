// The 3D forest follows the clock: night, dawn, day, dusk. Pure, so it is easy to test: an hour (0-24, local time) in,
// the colours and lights for that moment out. Between two key moments everything blends smoothly, so the forest never
// jumps from day to night.

export type Phase = 'night' | 'dawn' | 'morning' | 'midday' | 'afternoon' | 'golden' | 'sunset' | 'evening'
export interface Daylight {
  phase: Phase
  sky: string; ground: string // the background (and fog) and the ground
  hemiSky: string; hemiGround: string; hemi: number // the soft light from the sky and bounced off the ground
  sunColor: string; sun: number // the direct light
  orb: 'sun' | 'moon'; orbColor: string; orbSize: number
  orbArc: number // 0 = just risen (low, left), 0.5 = highest, 1 = about to set (low, right)
  stars: number // 0 (none) to 1 (full night sky)
}

type Key = Omit<Daylight, 'phase' | 'orb' | 'orbArc'> & { h: number }
const NIGHT: Omit<Key, 'h'> = { sky: '#0b1026', ground: '#1d3a2a', hemiSky: '#5a6bb0', hemiGround: '#10182e', hemi: 0.9, sunColor: '#9fb4ff', sun: 0.7, orbColor: '#e8ecff', orbSize: 17, stars: 1 }
const DAY: Omit<Key, 'h'> = { sky: '#bfe3ff', ground: '#63ae5c', hemiSky: '#ffffff', hemiGround: '#4a6b3a', hemi: 1.0, sunColor: '#fff4dc', sun: 1.5, orbColor: '#fff0a8', orbSize: 24, stars: 0 }
const KEYS: Key[] = [
  { h: 0, ...NIGHT },
  { h: 5, ...NIGHT },
  { h: 5.75, sky: '#2b3768', ground: '#24402f', hemiSky: '#6a70b8', hemiGround: '#151b33', hemi: 0.85, sunColor: '#a9a4ff', sun: 0.7, orbColor: '#ffc28a', orbSize: 22, stars: 0.5 }, // pre-dawn
  { h: 6.5, sky: '#f6b38e', ground: '#4f8a4e', hemiSky: '#ffd2b0', hemiGround: '#3a4a3a', hemi: 0.95, sunColor: '#ffb070', sun: 1.1, orbColor: '#ffb36b', orbSize: 27, stars: 0 }, // sunrise
  { h: 8, sky: '#cfe6f5', ground: '#5fa85a', hemiSky: '#fff3e0', hemiGround: '#4a6b3a', hemi: 1.0, sunColor: '#ffe9c4', sun: 1.35, orbColor: '#ffe6a0', orbSize: 25, stars: 0 }, // morning
  { h: 12, ...DAY }, // midday
  { h: 15, sky: '#b4dcf7', ground: '#63ae5c', hemiSky: '#fff8e8', hemiGround: '#4a6b3a', hemi: 1.0, sunColor: '#ffefcc', sun: 1.45, orbColor: '#fff0a8', orbSize: 24, stars: 0 }, // afternoon
  { h: 17.25, sky: '#f3d39a', ground: '#6aa651', hemiSky: '#ffe2a8', hemiGround: '#4f5a35', hemi: 1.0, sunColor: '#ffc46a', sun: 1.3, orbColor: '#ffcf5a', orbSize: 26, stars: 0 }, // golden hour
  { h: 18.5, sky: '#f08a5d', ground: '#4a7a45', hemiSky: '#ffb48a', hemiGround: '#4a4a4a', hemi: 1.05, sunColor: '#ff9a5a', sun: 1.25, orbColor: '#ff6a3a', orbSize: 29, stars: 0 }, // sunset
  { h: 19.5, sky: '#5b3f78', ground: '#2c4a33', hemiSky: '#c48ab8', hemiGround: '#2a2440', hemi: 0.95, sunColor: '#d99ad8', sun: 0.9, orbColor: '#f4eaff', orbSize: 17, stars: 0.35 }, // evening
  { h: 20.5, sky: '#1f2350', ground: '#20402f', hemiSky: '#6066b0', hemiGround: '#131a30', hemi: 0.88, sunColor: '#a3b0ff', sun: 0.72, orbColor: '#e8ecff', orbSize: 17, stars: 0.8 }, // late evening
  { h: 21.5, ...NIGHT },
  { h: 24, ...NIGHT },
]
const SUNRISE = 5.75, SUNSET = 19 // the disc is the sun between these, the moon the rest of the time

const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))
const mixHex = (a: string, b: string, t: number) => '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, '0')).join('')
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const smooth = (t: number) => t * t * (3 - 2 * t) // eases in and out, so the change is gentle at each key moment

export function daylightAt(hour: number): Daylight {
  const h = ((hour % 24) + 24) % 24
  const i = KEYS.findIndex((k, n) => n < KEYS.length - 1 && h >= k.h && h < KEYS[n + 1].h)
  const a = KEYS[i], b = KEYS[i + 1], t = smooth((h - a.h) / (b.h - a.h))
  const sunUp = h >= SUNRISE && h < SUNSET
  const orbArc = sunUp ? (h - SUNRISE) / (SUNSET - SUNRISE) : (((h - SUNSET) + 24) % 24) / (24 - (SUNSET - SUNRISE))
  const phase: Phase = h < 5.5 || h >= 21 ? 'night' : h < 7.25 ? 'dawn' : h < 11 ? 'morning' : h < 14 ? 'midday' : h < 16.75 ? 'afternoon' : h < 18 ? 'golden' : h < 19.1 ? 'sunset' : 'evening'
  return {
    phase, orb: sunUp ? 'sun' : 'moon', orbArc,
    sky: mixHex(a.sky, b.sky, t), ground: mixHex(a.ground, b.ground, t), hemiSky: mixHex(a.hemiSky, b.hemiSky, t), hemiGround: mixHex(a.hemiGround, b.hemiGround, t),
    hemi: lerp(a.hemi, b.hemi, t), sunColor: mixHex(a.sunColor, b.sunColor, t), sun: lerp(a.sun, b.sun, t),
    orbColor: mixHex(a.orbColor, b.orbColor, t), orbSize: lerp(a.orbSize, b.orbSize, t), stars: lerp(a.stars, b.stars, t),
  }
}

/** The local hour (with minutes as a fraction) in a time zone, e.g. 18.5 for half past six in the evening. */
export function hourIn(timeZone: string, at = Date.now()): number {
  try {
    const p = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(at))
    return Number(p.find((x) => x.type === 'hour')!.value) + Number(p.find((x) => x.type === 'minute')!.value) / 60
  } catch { const d = new Date(at); return d.getHours() + d.getMinutes() / 60 }
}
