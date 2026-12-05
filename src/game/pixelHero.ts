// The hero as pixel art, drawn in code (a Habitica-style chibi: big head, small body, gear you can see).
// Pure and deterministic: equipped gear in, a list of coloured rectangles out. No image files to load or ship, and a
// new gear piece only needs a small drawing function here. Every part gets an automatic dark outline.
import type { Category } from './unlocks'
import { itemFor } from './unlocks'

export const W = 52, H = 44 // wide enough for a weapon held out at an angle
const OX = 8 // drawing coordinates are relative to a 32 wide figure; this centres it on the canvas
type Color = string | null
const OUTLINE = '#2a2233'

export class Grid {
  px: Color[][]
  w: number
  h: number
  ox: number
  constructor(w = W, h = H, ox = OX) { this.w = w; this.h = h; this.ox = ox; this.px = Array.from({ length: h }, () => Array<Color>(w).fill(null)) }
  set(x: number, y: number, c: Color) { x += this.ox; if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.px[y][x] = c }
  get(x: number, y: number): Color { return this.px[y]?.[x + this.ox] ?? null }
  /** A copy moved by (dx, dy) pixels. */
  shifted(dx: number, dy: number): Grid {
    const g = new Grid(this.w, this.h, this.ox)
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (this.px[y][x]) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < this.w && ny < this.h) g.px[ny][nx] = this.px[y][x] }
    return g
  }
  /** A copy turned clockwise by `deg` around (cx, cy). Maps every destination pixel back to its source, so no holes. */
  rotated(cx: number, cy: number, deg: number): Grid {
    const g = new Grid(this.w, this.h, this.ox), a = (deg * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a), px = cx + this.ox
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const dx = x - px, dy = y - cy
      const sx = Math.round(px + dx * cos + dy * sin), sy = Math.round(cy - dx * sin + dy * cos)
      const c = this.px[sy]?.[sx]
      if (c) g.px[y][x] = c
    }
    return g
  }
  rect(x0: number, y0: number, x1: number, y1: number, c: Color) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.set(x, y, c) }
  line(x0: number, y0: number, x1: number, y1: number, c: Color) { // Bresenham
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1
    let err = dx + dy, x = x0, y = y0
    for (;;) {
      this.set(x, y, c)
      if (x === x1 && y === y1) break
      const e2 = 2 * err
      if (e2 >= dy) { err += dy; x += sx }
      if (e2 <= dx) { err += dx; y += sy }
    }
  }
  /** Adds a one-pixel outline around everything drawn so far. */
  outline(c: string = OUTLINE) {
    const add: [number, number][] = []
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (this.px[y][x]) continue
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => this.px[y + dy]?.[x + dx])) add.push([x, y])
    }
    for (const [x, y] of add) this.px[y][x] = c
  }
  paste(part: Grid) { for (let y = 0; y < part.h; y++) for (let x = 0; x < part.w; x++) if (part.px[y][x]) this.px[y][x] = part.px[y][x] }
}

// ---- colour helpers -------------------------------------------------------------------------------------------------
const mix = (hex: string, to: number, amt: number) => {
  const n = parseInt(hex.slice(1), 16), ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (to - v) * amt))
  return `#${ch.map((v) => v.toString(16).padStart(2, '0')).join('')}`
}
const dark = (hex: string, a = 0.28) => mix(hex, 0, a)
const light = (hex: string, a = 0.3) => mix(hex, 255, a)

const SKIN = '#f5cfa6', HAIR = '#6b3f2a', HAIR_HI = '#8f5a3b', EYE = '#2a2233', GOLD = '#f4c430', BROWN = '#6b4423'

// ---- the parts that never change ------------------------------------------------------------------------------------
function legs(spread = 0): Grid {
  const g = new Grid()
  for (const x0 of [12 - spread, 17 + spread]) { g.rect(x0, 34, x0 + 2, 37, '#3b4a6b'); g.rect(x0, 36, x0, 37, '#2c3650'); g.rect(x0 - 1, 38, x0 + 3, 40, '#5a3b22'); g.rect(x0 - 1, 40, x0 + 3, 40, '#3e2816') }
  g.outline(); return g
}
function head(): Grid {
  const g = new Grid()
  g.rect(9, 12, 22, 22, SKIN); g.set(9, 22, null); g.set(22, 22, null)
  // hair: a rounded cap, side locks and a fringe over the forehead
  g.rect(9, 9, 22, 12, HAIR); g.set(9, 9, null); g.set(22, 9, null)
  g.rect(8, 11, 9, 17, HAIR); g.rect(22, 11, 23, 17, HAIR)
  g.rect(9, 13, 16, 13, HAIR); g.rect(20, 13, 22, 13, HAIR); g.rect(9, 14, 11, 14, HAIR); g.rect(21, 14, 22, 14, HAIR)
  g.rect(11, 10, 15, 10, HAIR_HI)
  // a focused look: eyebrows angled in toward the nose, narrow eyes, a flat determined mouth, no blush
  const BROW = '#3b2418'
  for (const [x, y] of [[11, 14], [12, 14], [13, 15], [20, 14], [19, 14], [18, 15]]) g.set(x, y, BROW)
  for (const x of [12, 18]) { g.rect(x, 16, x + 1, 17, EYE); g.set(x, 16, '#ffffff') }
  g.rect(14, 20, 17, 20, '#8a3a3a')
  g.outline(); return g
}

// ---- armor (changes the whole torso) --------------------------------------------------------------------------------
const ARMOR: Record<string, (g: Grid, c: { base: string; dark: string; light: string }) => void> = {
  cloth: () => {},
  leather: (g) => { g.line(11, 24, 19, 29, '#4a2f1a'); g.line(20, 24, 12, 29, '#4a2f1a'); for (const [x, y] of [[11, 24], [20, 24], [15, 26], [16, 26]]) g.set(x, y, '#d9b27a') },
  chain: (g, c) => { for (let y = 23; y <= 33; y++) for (let x = 9; x <= 22; x++) if (g.get(x, y) === c.base && (x + y) % 2 === 0) g.set(x, y, c.light) },
  plate: (g, c) => { g.rect(8, 23, 11, 25, c.light); g.rect(20, 23, 23, 25, c.light); g.rect(13, 25, 18, 29, c.light); g.rect(13, 29, 18, 29, c.dark); g.rect(8, 25, 11, 25, c.dark); g.rect(20, 25, 23, 25, c.dark) },
  dragon: (g, c) => { g.rect(8, 23, 11, 25, c.dark); g.rect(20, 23, 23, 25, c.dark); for (const x of [8, 11, 20, 23]) g.rect(x, 21, x, 22, '#3b0d0d'); g.rect(15, 25, 16, 28, GOLD); g.set(15, 26, '#ffffff'); g.rect(11, 23, 20, 23, GOLD) },
}
function body(armorKey: string, swatch: string): Grid {
  const g = new Grid(), c = { base: swatch, dark: dark(swatch), light: light(swatch) }
  g.rect(11, 23, 20, 33, c.base)
  g.rect(11, 24, 12, 30, c.light); g.rect(19, 24, 20, 33, c.dark) // light from the left, shade on the right
  g.rect(11, 31, 20, 33, c.dark)
  for (const x0 of [9, 21]) { g.rect(x0, 24, x0 + 1, 31, c.base); g.rect(x0 + (x0 === 9 ? 0 : 1), 24, x0 + (x0 === 9 ? 0 : 1), 31, x0 === 9 ? c.light : c.dark); g.rect(x0, 32, x0 + 1, 32, SKIN) }
  g.rect(11, 30, 20, 30, BROWN); g.rect(15, 30, 16, 30, GOLD) // belt with a buckle
  ;(ARMOR[armorKey] ?? ARMOR.cloth)(g, c)
  g.outline(); return g
}

// ---- shields (left hand) --------------------------------------------------------------------------------------------
function shield(key: string, swatch: string): Grid {
  const g = new Grid(), base = swatch, boss = key === 'gold' ? '#fff3b0' : '#f1d56b'
  g.rect(2, 22, 9, 28, base); g.rect(3, 29, 8, 29, base); g.rect(4, 30, 7, 30, base); g.rect(5, 31, 6, 32, base)
  g.rect(2, 22, 3, 29, light(base)); g.rect(8, 22, 9, 29, dark(base)); g.rect(7, 29, 8, 29, dark(base)); g.rect(6, 30, 7, 30, dark(base)); g.set(6, 31, dark(base)); g.set(6, 32, dark(base))
  if (key === 'wooden') { g.rect(5, 22, 5, 30, dark(base, 0.35)); g.rect(2, 25, 9, 25, dark(base, 0.35)) }
  else { g.rect(5, 24, 6, 27, boss); g.set(5, 24, '#ffffff') }
  if (key === 'dragon') { g.set(2, 21, '#3b0d0d'); g.set(9, 21, '#3b0d0d'); g.set(5, 21, '#3b0d0d'); g.set(6, 21, '#3b0d0d') }
  if (key === 'crystal') { g.line(3, 23, 8, 28, '#ffffff'); g.set(4, 23, '#ffffff') }
  g.outline(); return g
}

// ---- weapons (right hand, held upright) -----------------------------------------------------------------------------
const hand = (g: Grid) => g.rect(23, 31, 25, 32, SKIN)
const sword = (b: [string, string, string], guard: string) => (g: Grid) => {
  g.rect(24, 9, 24, 27, b[0]); g.rect(25, 8, 25, 27, b[1]); g.rect(26, 9, 26, 27, b[2]); g.set(25, 7, b[0]) // blade
  g.rect(22, 28, 28, 29, guard); g.rect(25, 30, 25, 33, BROWN); g.rect(24, 34, 26, 34, guard)
}
const WEAPONS: Record<string, (g: Grid) => void> = {
  wooden: sword(['#e3b982', '#c8955a', '#9a6a38'], '#6b4423'),
  iron: sword(['#f2f5fa', '#cfd6e0', '#98a2b3'], GOLD),
  axe: (g) => {
    g.rect(25, 11, 26, 34, BROWN); g.rect(25, 11, 25, 34, '#8a5a2b')
    g.rect(21, 10, 26, 17, '#aab4c3'); g.set(21, 10, null); g.set(21, 17, null); g.rect(21, 11, 21, 16, '#eef1f6'); g.rect(26, 10, 26, 17, '#7b8697')
    g.rect(27, 12, 29, 14, '#aab4c3'); g.rect(27, 14, 29, 14, '#7b8697')
  },
  bow: (g) => {
    const pts: [number, number][] = [[28, 7], [25, 11], [24, 16], [24, 24], [25, 29], [28, 33]]
    for (let i = 0; i + 1 < pts.length; i++) { g.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], '#8a5a2b'); g.line(pts[i][0] + 1, pts[i][1], pts[i + 1][0] + 1, pts[i + 1][1], '#6b4423') }
    g.line(29, 8, 29, 32, '#f1f1f1'); g.rect(24, 18, 26, 23, '#4a2f1a')
  },
  wand: (g) => {
    g.line(25, 34, 25, 15, '#7a5230'); g.rect(24, 32, 26, 33, '#4a2f1a')
    g.rect(23, 11, 27, 11, GOLD); g.rect(25, 9, 25, 13, GOLD); g.rect(24, 10, 26, 12, GOLD); g.set(25, 11, '#ffffff'); g.set(22, 8, '#ffe9a3'); g.set(28, 14, '#ffe9a3')
  },
  trident: (g) => {
    g.rect(25, 10, 25, 34, '#3fb6c9'); g.rect(22, 11, 28, 12, '#3fb6c9'); g.rect(22, 6, 22, 11, '#3fb6c9'); g.rect(28, 6, 28, 11, '#3fb6c9'); g.rect(25, 5, 25, 11, '#7be3f2')
    g.set(22, 5, '#7be3f2'); g.set(28, 5, '#7be3f2'); g.rect(24, 30, 26, 30, GOLD)
  },
}

// ---- costumes (headgear) --------------------------------------------------------------------------------------------
const HATS: Record<string, (g: Grid) => void> = {
  none: () => {},
  cap: (g) => { g.rect(9, 8, 22, 11, '#2f4b8a'); g.set(9, 8, null); g.set(22, 8, null); g.rect(9, 11, 23, 11, '#223766'); g.rect(11, 9, 14, 9, '#4a6cb8'); g.set(15, 7, GOLD); g.set(16, 7, GOLD) },
  grad: (g) => { g.rect(6, 7, 25, 8, '#22222c'); g.rect(9, 5, 22, 6, '#2f2f3a'); g.rect(11, 9, 20, 11, '#22222c'); g.rect(6, 7, 6, 8, null); g.line(24, 8, 24, 13, GOLD); g.rect(23, 14, 25, 14, GOLD) },
  helmet: (g) => { g.rect(9, 7, 22, 13, '#aab4c3'); g.set(9, 7, null); g.set(22, 7, null); g.rect(9, 12, 22, 13, '#7b8697'); g.rect(11, 8, 14, 8, '#eef1f6'); g.rect(15, 3, 16, 7, '#d33a3a'); g.rect(15, 3, 15, 5, '#f06a6a') },
  top: (g) => { g.rect(8, 9, 23, 10, '#1d1d26'); g.rect(11, 2, 20, 9, '#2a2a36'); g.rect(11, 8, 20, 8, '#b3262c'); g.rect(12, 3, 12, 7, '#4a4a5c') },
  santa: (g) => { g.rect(9, 11, 22, 12, '#f4f4f8'); g.rect(10, 8, 21, 10, '#d33a3a'); g.rect(12, 6, 20, 7, '#d33a3a'); g.rect(15, 4, 21, 5, '#d33a3a'); g.rect(19, 3, 23, 4, '#d33a3a'); g.rect(23, 4, 25, 6, '#f4f4f8') },
  flower: (g) => {
    g.rect(9, 9, 22, 10, '#4ea35a')
    for (const [x, c] of [[10, '#f58ac0'], [14, '#ffd23f'], [18, '#fff'], [21, '#f58ac0']] as const) { g.rect(x - 1, 7, x + 1, 9, c); g.set(x, 8, x === 14 || x === 18 ? '#e8731a' : '#ffd23f') }
  },
  straw: (g) => { g.rect(5, 10, 26, 11, '#e9c46a'); g.rect(10, 5, 21, 9, '#f4d78a'); g.rect(10, 8, 21, 8, '#c2410c'); g.rect(5, 11, 26, 11, '#c9a24d') },
  pumpkin: (g) => { g.rect(9, 6, 22, 12, '#e8731a'); g.set(9, 6, null); g.set(22, 6, null); g.rect(13, 6, 13, 12, '#b8550f'); g.rect(18, 6, 18, 12, '#b8550f'); g.rect(15, 3, 16, 5, '#3f8f3a'); g.rect(12, 9, 13, 10, '#ffd23f'); g.rect(18, 9, 19, 10, '#ffd23f') },
  crown: (g) => {
    g.rect(10, 6, 21, 9, GOLD); for (const x of [10, 15, 16, 21]) g.rect(x, 3, x, 5, GOLD); g.rect(10, 4, 10, 5, GOLD); g.rect(21, 4, 21, 5, GOLD)
    g.rect(10, 9, 21, 9, '#c99a0a'); g.set(12, 7, '#e5484d'); g.set(15, 7, '#4cc9f0'); g.set(16, 7, '#4cc9f0'); g.set(19, 7, '#3ddc84'); g.set(11, 6, '#fff3b0')
  },
}

// Stances only change how the same gear is posed. They are free and cosmetic.
export const STANCES = [
  { id: 'ready', label: 'Ready', hint: 'Standing tall, weapon at your side.' },
  { id: 'guard', label: 'Guard', hint: 'Shield raised in front, weapon angled forward.' },
  { id: 'attack', label: 'Attack', hint: 'A wide lunge with the weapon pointing forward.' },
] as const
export type Stance = (typeof STANCES)[number]['id']
export const DEFAULT_STANCE: Stance = 'ready'
const POSE: Record<Stance, { weapon: number; shield: [number, number]; spread: number }> = {
  ready: { weapon: 0, shield: [0, 0], spread: 0 },
  guard: { weapon: 18, shield: [6, -1], spread: 0 },
  attack: { weapon: 30, shield: [-1, 1], spread: 1 },
}
export const stanceOf = (s: string): Stance => (s in POSE ? (s as Stance) : DEFAULT_STANCE)

export interface PixelRect { x: number; y: number; w: number; h: number; fill: string }

/** Horizontal runs of one colour: few rectangles, crisp at any size. */
export function toRects(g: Grid): PixelRect[] {
  const rects: PixelRect[] = []
  for (let y = 0; y < g.h; y++) {
    let x = 0
    while (x < g.w) {
      const c = g.px[y][x]
      if (!c) { x++; continue }
      let e = x; while (e + 1 < g.w && g.px[y][e + 1] === c) e++
      rects.push({ x, y, w: e - x + 1, h: 1, fill: c }); x = e + 1
    }
  }
  return rects
}

/** The hero for the given equipped keys, as horizontal runs of one colour (few rectangles, crisp at any size). */
export function heroPixels(equipped: Record<Category, string>, stance: string = DEFAULT_STANCE): { w: number; h: number; rects: PixelRect[] } {
  const pose = POSE[stanceOf(stance)]
  const swatch = (slot: Category, fallback: string) => itemFor(slot, equipped[slot])?.swatch ?? fallback
  const main = new Grid()
  for (let x = 8; x <= 23; x++) main.set(x, 41, 'rgba(0,0,0,0.16)'); for (let x = 11; x <= 20; x++) main.set(x, 42, 'rgba(0,0,0,0.16)') // ground shadow
  main.paste(legs(pose.spread))
  main.paste(body(equipped.armor, swatch('armor', '#7c8aa5')))
  main.paste(shield(itemFor('shield', equipped.shield) ? equipped.shield : 'wooden', swatch('shield', '#a97c50')).shifted(...pose.shield))
  const w = new Grid(); (WEAPONS[equipped.weapon] ?? WEAPONS.wooden)(w)
  const turned = w.rotated(25, 32, pose.weapon); turned.outline(); main.paste(turned) // pivots on the hand
  const hnd = new Grid(); hand(hnd); hnd.outline(); main.paste(hnd)
  main.paste(head())
  const h = new Grid(); (HATS[equipped.costume] ?? HATS.none)(h); if (equipped.costume !== 'none') h.outline(); main.paste(h)

  return { w: main.w, h: main.h, rects: toRects(main) }
}
