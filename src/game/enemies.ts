// The daily enemies. One per day, picked from the date alone, so every device shows the same one with no stored state.
// Every ordinary enemy is a fair fight for a normal day; every Sunday is a boss.
import { BATTLE } from './balance'
import type { SeasonId } from '../time'
import { Grid, toRects, type PixelRect } from './pixelHero'

export interface Enemy { id: string; name: string; boss: boolean; hp: number; gold: number; blurb: string } // hp = difficulty (1 = a normal day)

export const ENEMIES: Enemy[] = [
  { id: 'slime', name: 'Procrastination Slime', boss: false, hp: 0.8, gold: 30, blurb: 'Soft, sticky, and it swallows hours.' },
  { id: 'bat', name: 'Notification Bat', boss: false, hp: 0.9, gold: 35, blurb: 'Flutters in just as you start.' },
  { id: 'goblin', name: 'Tab Goblin', boss: false, hp: 1, gold: 40, blurb: 'Opens forty tabs and hides the one you need.' },
  { id: 'skeleton', name: 'Unread-Mail Skeleton', boss: false, hp: 1, gold: 40, blurb: 'Rattles every time you look away.' },
  { id: 'wolf', name: 'Deadline Wolf', boss: false, hp: 1.1, gold: 45, blurb: 'Gets faster the longer you wait.' },
  { id: 'ghost', name: 'Doomscroll Ghost', boss: false, hp: 1.1, gold: 45, blurb: 'Pulls you in one more swipe at a time.' },
  { id: 'golem', name: 'Meeting Golem', boss: false, hp: 1.25, gold: 55, blurb: 'Slow, heavy, and it could have been an email.' },
  { id: 'ogre', name: 'Ogre of Overwhelm', boss: true, hp: 1.6, gold: 160, blurb: 'The whole to-do list at once.' },
  { id: 'lich', name: 'The Perfectionist Lich', boss: true, hp: 1.6, gold: 160, blurb: 'Nothing is ever quite finished.' },
  { id: 'dragon', name: 'Burnout Dragon', boss: true, hp: 1.6, gold: 160, blurb: 'Breathes fire on anyone who never rests.' },
]
const ORDINARY = ENEMIES.filter((e) => !e.boss), BOSSES = ENEMIES.filter((e) => e.boss)

/** Days since 1970-01-01 for a 'YYYY-MM-DD' key (a calendar count, so no time zone is involved). */
export const dayNumber = (day: string) => Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000)
// 1970-01-01 was a Thursday, so day number 3 was a Sunday: the boss always arrives on Sunday.
export const isBossDay = (day: string) => dayNumber(day) % BATTLE.bossEvery === 3

// A small integer hash so neighbouring days do not pick neighbouring enemies.
const hash = (n: number) => { let x = (n * 2654435761) >>> 0; x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; x ^= x >>> 13; return x >>> 0 }
/** 0 = Monday ... 6 = Sunday (1970-01-01 was a Thursday). */
export const weekdayIndex = (day: string) => (dayNumber(day) + 3) % 7
export const weekStartOf = (day: string) => new Date((dayNumber(day) - weekdayIndex(day)) * 86_400_000).toISOString().slice(0, 10)
export const inCampaign = (day: string) => day >= BATTLE.campaignStart

/** The week's line-up, fixed from Monday: six different ordinary enemies for Monday to Saturday and a boss for Sunday. */
export function weekQueue(weekStart: string): Enemy[] {
  const n = dayNumber(weekStart)
  const six = ORDINARY.map((e, i) => ({ e, k: hash(n * 13 + i + 1) })).sort((a, b) => a.k - b.k).slice(0, 6).map((x) => x.e)
  return [...six, BOSSES[hash(n * 5 + 2) % BOSSES.length]]
}

export function enemyForDay(day: string): Enemy {
  if (inCampaign(day)) return weekQueue(weekStartOf(day))[weekdayIndex(day)]
  const n = dayNumber(day), pool = isBossDay(day) ? BOSSES : ORDINARY
  return pool[hash(n) % pool.length]
}

/** The enemy's escort for a day, picked from the date alone like the enemy itself: 2 minions, or 4 around a boss.
 *  They are scenery for the arena (the fight's HP and damage are unchanged), and never repeat the leader. */
export function hordeForDay(day: string): Enemy[] {
  const n = dayNumber(day), leader = enemyForDay(day).id, pool = ORDINARY.filter((e) => e.id !== leader), count = isBossDay(day) ? 4 : 2
  return Array.from({ length: count }, (_, i) => pool[hash(n * 7 + i + 11) % pool.length])
}

// ---- pixel art (28 x 28, drawn with primitives and outlined automatically) ---------------------------------------------
const disc = (g: Grid, cx: number, cy: number, r: number, c: string) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.6) g.set(cx + x, cy + y, c) }
const ellipse = (g: Grid, cx: number, cy: number, rx: number, ry: number, c: string) => { for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) if ((x * x) / (rx * rx) + (y * y) / (ry * ry) <= 1.05) g.set(cx + x, cy + y, c) }
const EYE = '#1d1a26', WHITE = '#ffffff', RED = '#e5484d', GLOW = '#ffd23f'

const SPRITES: Record<string, (g: Grid) => void> = {
  slime: (g) => {
    ellipse(g, 14, 18, 10, 7, '#5fcf6b'); ellipse(g, 14, 13, 7, 5, '#5fcf6b'); g.rect(4, 21, 24, 24, '#5fcf6b'); g.rect(5, 24, 23, 24, '#3fa24c')
    g.rect(9, 11, 11, 12, '#a8f0b0'); g.rect(10, 10, 12, 10, '#a8f0b0'); g.rect(10, 17, 11, 20, EYE); g.rect(17, 17, 18, 20, EYE); g.set(10, 17, WHITE); g.set(17, 17, WHITE); g.rect(13, 21, 15, 21, EYE)
  },
  bat: (g) => {
    ellipse(g, 14, 15, 4, 5, '#4a3b6b'); g.rect(10, 8, 11, 10, '#4a3b6b'); g.rect(17, 8, 18, 10, '#4a3b6b')
    for (const s of [-1, 1]) { const x = (d: number) => 14 + s * d; g.rect(Math.min(x(5), x(13)), 9, Math.max(x(5), x(13)), 15, '#6b57a1'); for (const d of [6, 9, 12]) g.rect(x(d), 16, x(d), 18, '#6b57a1'); g.rect(Math.min(x(5), x(13)), 9, Math.min(x(5), x(13)), 15, '#3b2f57') }
    g.rect(12, 13, 12, 14, RED); g.rect(16, 13, 16, 14, RED); g.rect(13, 17, 13, 18, WHITE); g.rect(15, 17, 15, 18, WHITE)
  },
  goblin: (g) => {
    g.rect(10, 17, 18, 25, '#7a5a34'); g.rect(10, 17, 18, 18, '#a07a48'); ellipse(g, 14, 12, 7, 6, '#7bc043'); g.rect(3, 10, 7, 12, '#7bc043'); g.rect(21, 10, 25, 12, '#7bc043'); g.rect(2, 9, 4, 10, '#7bc043'); g.rect(24, 9, 26, 10, '#7bc043')
    g.rect(10, 11, 12, 12, GLOW); g.rect(16, 11, 18, 12, GLOW); g.set(11, 11, EYE); g.set(17, 11, EYE); g.rect(11, 15, 17, 15, EYE); g.set(11, 16, WHITE); g.set(17, 16, WHITE)
    g.rect(21, 17, 22, 26, '#6b4423'); g.rect(20, 14, 23, 18, '#8a5a2b'); g.rect(10, 25, 12, 26, '#4a3b2a'); g.rect(16, 25, 18, 26, '#4a3b2a')
  },
  skeleton: (g) => {
    ellipse(g, 14, 9, 6, 6, '#eee9dd'); g.rect(10, 13, 18, 15, '#eee9dd'); g.rect(10, 8, 12, 11, EYE); g.rect(16, 8, 18, 11, EYE); g.set(14, 12, EYE); g.rect(11, 15, 11, 15, EYE); g.rect(13, 15, 13, 15, EYE); g.rect(15, 15, 15, 15, EYE); g.rect(17, 15, 17, 15, EYE)
    g.rect(13, 16, 14, 25, '#eee9dd'); for (const y of [18, 20, 22]) g.rect(9, y, 19, y, '#eee9dd'); g.rect(9, 18, 9, 22, '#cfc9b8'); g.rect(19, 18, 19, 22, '#cfc9b8'); g.rect(11, 25, 12, 26, '#eee9dd'); g.rect(16, 25, 17, 26, '#eee9dd')
  },
  wolf: (g) => {
    ellipse(g, 14, 15, 9, 8, '#8d93a0'); g.rect(4, 5, 8, 10, '#8d93a0'); g.rect(20, 5, 24, 10, '#8d93a0'); g.rect(5, 6, 6, 9, '#c7a0a8'); g.rect(22, 6, 23, 9, '#c7a0a8')
    ellipse(g, 14, 19, 5, 4, '#c9ced8'); g.rect(13, 17, 15, 18, EYE); g.rect(8, 12, 10, 13, GLOW); g.rect(18, 12, 20, 13, GLOW); g.set(9, 12, EYE); g.set(19, 12, EYE)
    g.rect(11, 21, 17, 21, EYE); g.set(12, 22, WHITE); g.set(16, 22, WHITE)
  },
  ghost: (g) => {
    ellipse(g, 14, 12, 8, 8, '#e8f0ff'); g.rect(6, 12, 22, 22, '#e8f0ff'); for (const x of [6, 10, 14, 18]) g.rect(x, 23, x + 3, 24, '#e8f0ff'); for (const x of [8, 12, 16, 20]) g.rect(x, 25, x + 1, 25, '#e8f0ff')
    g.rect(6, 17, 7, 22, '#c4d2f0'); g.rect(10, 11, 12, 15, EYE); g.rect(16, 11, 18, 15, EYE); g.set(10, 11, WHITE); g.set(16, 11, WHITE); ellipse(g, 14, 19, 2, 2, EYE)
  },
  golem: (g) => {
    g.rect(7, 4, 21, 12, '#8a8f98'); g.rect(4, 13, 24, 23, '#767b85'); g.rect(1, 13, 5, 22, '#8a8f98'); g.rect(23, 13, 27, 22, '#8a8f98'); g.rect(8, 24, 12, 26, '#5f646d'); g.rect(16, 24, 20, 26, '#5f646d')
    g.rect(7, 4, 21, 5, '#aeb3bc'); g.rect(9, 8, 11, 9, GLOW); g.rect(17, 8, 19, 9, GLOW); g.rect(11, 11, 17, 11, EYE); g.rect(12, 16, 16, 16, '#5f646d'); g.rect(10, 19, 18, 19, '#5f646d')
  },
  ogre: (g) => {
    g.rect(7, 16, 21, 27, '#5a7a3a'); g.rect(3, 15, 8, 24, '#6b8f45'); g.rect(20, 15, 25, 24, '#6b8f45'); ellipse(g, 14, 10, 8, 7, '#6b8f45')
    g.rect(5, 3, 7, 7, '#e8dcc0'); g.rect(21, 3, 23, 7, '#e8dcc0'); g.rect(10, 8, 12, 9, RED); g.rect(16, 8, 18, 9, RED); g.rect(9, 6, 13, 6, '#2f4a1c'); g.rect(15, 6, 19, 6, '#2f4a1c')
    g.rect(10, 13, 18, 14, EYE); g.rect(11, 12, 11, 12, WHITE); g.rect(17, 12, 17, 12, WHITE); g.rect(9, 18, 19, 19, '#8a5a2b'); g.rect(13, 18, 15, 19, GOLD)
  },
  lich: (g) => {
    g.rect(6, 10, 22, 27, '#3a2a63'); ellipse(g, 14, 9, 8, 7, '#3a2a63'); g.rect(6, 21, 22, 27, '#2a1d4a'); g.rect(10, 11, 18, 17, '#1a1230'); ellipse(g, 14, 13, 4, 4, '#eee9dd')
    g.rect(11, 12, 12, 13, '#b86bff'); g.rect(16, 12, 17, 13, '#b86bff'); g.rect(13, 16, 15, 16, EYE); g.rect(3, 14, 5, 24, '#6b4423'); disc(g, 4, 11, 3, '#b86bff'); g.set(3, 10, WHITE)
  },
  dragon: (g) => {
    ellipse(g, 14, 17, 7, 8, '#c2410c'); ellipse(g, 14, 10, 6, 5, '#d9541a'); g.rect(1, 6, 7, 17, '#8f2d0a'); g.rect(21, 6, 27, 17, '#8f2d0a'); g.rect(2, 7, 3, 16, '#b8400f'); g.rect(24, 7, 25, 16, '#b8400f')
    g.rect(8, 2, 9, 6, '#e8dcc0'); g.rect(19, 2, 20, 6, '#e8dcc0'); g.rect(11, 9, 12, 10, GLOW); g.rect(16, 9, 17, 10, GLOW); g.set(11, 9, EYE); g.set(17, 9, EYE)
    ellipse(g, 14, 13, 3, 2, '#f08a5d'); g.set(13, 13, EYE); g.set(15, 13, EYE); g.rect(10, 20, 18, 25, '#f2b27a'); g.rect(11, 22, 17, 22, '#d99a60'); g.rect(10, 26, 12, 27, '#8f2d0a'); g.rect(16, 26, 18, 27, '#8f2d0a')
  },
}
const GOLD = '#f4c430'

// Seasonal enemies: the same monster with a little headgear for the time of year (stats are unchanged, it is only a look).
const HEADGEAR: Record<SeasonId, (g: Grid, x: number, y: number) => void> = {
  winter: (g, x, y) => { g.rect(x - 3, y - 1, x + 3, y, '#f4f4f8'); g.rect(x - 2, y - 3, x + 2, y - 2, '#d33a3a'); g.rect(x - 1, y - 5, x + 1, y - 4, '#d33a3a'); g.rect(x + 1, y - 6, x + 3, y - 5, '#d33a3a'); g.set(x + 3, y - 7, '#f4f4f8'); g.set(x + 4, y - 7, '#f4f4f8') }, // Santa hat
  spring: (g, x, y) => { for (const [dx, dy] of [[0, -3], [-2, -1], [2, -1], [-1, 0], [1, 0]]) g.rect(x + dx - 1, y + dy - 1, x + dx, y + dy, '#f58ac0'); g.rect(x - 1, y - 2, x, y - 1, '#ffd23f') }, // a flower
  summer: (g, x, y) => { g.rect(x - 5, y - 1, x + 5, y, '#e9c46a'); g.rect(x - 3, y - 3, x + 3, y - 2, '#f4d78a'); g.rect(x - 3, y - 2, x + 3, y - 2, '#c2410c') }, // a straw hat
  autumn: (g, x, y) => { g.rect(x - 3, y - 4, x + 3, y, '#e8731a'); g.rect(x - 2, y - 5, x + 2, y - 5, '#e8731a'); g.rect(x - 1, y - 4, x - 1, y, '#b8550f'); g.rect(x + 1, y - 4, x + 1, y, '#b8550f'); g.rect(x, y - 7, x, y - 6, '#3f8f3a') }, // a pumpkin
}
export function enemyPixels(id: string, season?: SeasonId): { w: number; h: number; rects: PixelRect[] } {
  if (!season) {
    const g = new Grid(30, 30, 1) // a one pixel margin so the outline is never clipped
    ;(SPRITES[id] ?? SPRITES.slime)(g); g.outline()
    return { w: g.w, h: g.h, rects: toRects(g) }
  }
  const raw = new Grid(30, 38, 1); (SPRITES[id] ?? SPRITES.slime)(raw)
  const body = raw.shifted(0, 8) // room above the head for the seasonal headgear (the canvas is taller)
  let top = 0; while (top < body.h && body.px[top].every((c) => !c)) top++
  const xs: number[] = []; body.px[top].forEach((c, x) => { if (c) xs.push(x - body.ox) })
  const cx = Math.round(xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length))
  HEADGEAR[season](body, cx, top + 1); body.outline()
  return { w: body.w, h: body.h, rects: toRects(body) }
}
