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

// A flowing cape behind the hero, billowing to the left (away from the weapon).
function cape(): Grid {
  const g = new Grid(), C = '#d6353b', D = '#9c2429', L = '#f0646a'
  g.rect(10, 22, 21, 37, C); g.rect(10, 22, 11, 36, L); g.rect(19, 24, 21, 37, D)
  for (let i = 0; i < 16; i++) { const y = 24 + i, x0 = 9 - Math.min(9, Math.floor(i * 0.9)), tail = i > 11 ? 2 : 0; g.rect(x0 - tail, y, 11, y, i % 4 < 2 ? C : D) } // a streaming flap
  g.set(-2, 38, D); g.set(-3, 39, D) // ragged tip
  g.rect(12, 22, 19, 22, GOLD) // gold clasp line at the neck
  g.outline(); return g
}

// ---- the parts that never change ------------------------------------------------------------------------------------
function legs(spread = 0): Grid {
  const g = new Grid()
  for (const x0 of [12 - spread, 17 + spread]) { g.rect(x0, 34, x0 + 2, 37, '#3b4a6b'); g.rect(x0, 36, x0, 37, '#2c3650'); g.rect(x0 - 1, 38, x0 + 3, 40, '#5a3b22'); g.rect(x0 - 1, 40, x0 + 3, 40, '#3e2816') }
  g.outline(); return g
}
// ---- faces (free and cosmetic, picked in the Hero tab) ----------------------------------------------------------------
const BROW = '#3b2418', MOUTH = '#8a3a3a', BLUSH = '#f59a8a'
const eyes = (g: Grid, glint = '#6fb7ff') => { for (const x of [12, 18]) { g.rect(x, 15, x + 1, 17, EYE); g.set(x, 15, '#ffffff'); g.set(x + 1, 16, glint) } }
const brows = (g: Grid, inner: number, outer = 13) => { // inner/outer are the rows of the brow end near the nose / the temple
  for (const [x, y] of [[11, outer], [12, (inner + outer) / 2 | 0], [13, inner], [20, outer], [19, (inner + outer) / 2 | 0], [18, inner]] as const) g.set(x, y, BROW)
}
const cheeks = (g: Grid, c = BLUSH) => { for (const x of [10, 11, 20, 21]) g.set(x, 18, c) }
const FACES: Record<string, (g: Grid) => void> = {
  happy: (g) => { brows(g, 13); eyes(g); cheeks(g); g.set(13, 19, MOUTH); g.set(18, 19, MOUTH); g.rect(14, 20, 17, 20, MOUTH); g.rect(14, 19, 17, 19, '#ffffff') }, // a big grin
  calm: (g) => { brows(g, 13); for (const x of [12, 18]) { g.rect(x, 16, x + 1, 17, EYE); g.set(x, 16, '#ffffff') } cheeks(g, '#f2b8a0'); g.set(13, 19, MOUTH); g.set(18, 19, MOUTH); g.rect(14, 20, 17, 20, MOUTH) }, // a gentle smile
  determined: (g) => { brows(g, 14, 12); for (const x of [12, 18]) { g.rect(x, 16, x + 1, 17, EYE); g.set(x, 16, '#ffffff') } g.rect(14, 20, 17, 20, MOUTH); g.set(18, 19, MOUTH) }, // a focused smirk
  cool: (g) => { // shades
    g.rect(10, 15, 14, 17, '#15151c'); g.rect(17, 15, 21, 17, '#15151c'); g.rect(15, 15, 16, 15, '#15151c'); g.set(11, 15, '#6fb7ff'); g.set(18, 15, '#6fb7ff'); g.set(12, 16, '#3a3a52'); g.set(19, 16, '#3a3a52')
    g.rect(14, 20, 17, 20, MOUTH); g.set(18, 19, MOUTH)
  },
  fierce: (g) => { brows(g, 15, 12); for (const x of [12, 18]) { g.rect(x, 16, x + 1, 17, EYE); g.set(x + (x === 12 ? 1 : 0), 16, '#ffffff') } g.rect(14, 19, 17, 21, '#6b1e1e'); g.rect(14, 19, 17, 19, '#ffffff') }, // a battle cry
  sleepy: (g) => { brows(g, 14, 14); for (const x of [12, 18]) { g.rect(x, 16, x + 1, 16, EYE); g.rect(x, 15, x + 1, 15, '#e3b48a') } g.rect(15, 20, 16, 20, '#a0504a'); g.set(21, 14, '#8ec5ff'); g.set(21, 15, '#8ec5ff') }, // heavy lids, a stray sweat drop
  wink: (g) => { brows(g, 13); for (const [x, y] of [[18, 16], [19, 17], [20, 16]] as const) g.set(x, y, EYE); g.rect(12, 15, 13, 17, EYE); g.set(12, 15, '#ffffff'); cheeks(g); g.set(13, 19, MOUTH); g.set(18, 19, MOUTH); g.rect(14, 20, 17, 20, MOUTH); g.rect(15, 19, 16, 19, '#ffffff') },
}
export const FACE_LIST = [
  { id: 'calm', label: 'Calm' }, { id: 'determined', label: 'Determined' }, { id: 'happy', label: 'Happy' }, { id: 'cool', label: 'Cool' },
  { id: 'fierce', label: 'Fierce' }, { id: 'sleepy', label: 'Sleepy' }, { id: 'wink', label: 'Wink' },
] as const
export const DEFAULT_FACE = 'calm'
export const faceOf = (f: string | undefined) => (f && f in FACES ? f : DEFAULT_FACE)

function head(face: string): Grid {
  const g = new Grid()
  g.rect(9, 12, 22, 22, SKIN); g.set(9, 22, null); g.set(22, 22, null)
  // hair: a rounded cap, side locks and a fringe over the forehead
  g.rect(9, 9, 22, 12, HAIR); g.set(9, 9, null); g.set(22, 9, null)
  g.rect(8, 11, 9, 17, HAIR); g.rect(22, 11, 23, 17, HAIR)
  g.rect(9, 13, 16, 13, HAIR); g.rect(20, 13, 22, 13, HAIR); g.rect(9, 14, 11, 14, HAIR); g.rect(21, 14, 22, 14, HAIR)
  g.rect(11, 10, 15, 10, HAIR_HI)
  FACES[faceOf(face)](g)
  // a red headband with a tail flying behind: it is always on, so the hero looks ready for action
  g.rect(8, 12, 23, 12, '#e5484d'); g.rect(8, 11, 23, 11, '#c93a3f'); g.set(14, 11, '#ff8a8a'); g.set(15, 11, '#ff8a8a')
  g.line(8, 12, 3, 10, '#e5484d'); g.line(8, 11, 2, 13, '#c93a3f'); g.set(2, 14, '#e5484d')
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
  // Ranger hood: a forest-green hood that frames the face and falls to the shoulders, lit from the left.
  cap: (g) => {
    const G = '#3f7d3a', L = '#5fa35a', D = '#2c5a29', IN = '#1f3d1d'
    g.rect(12, 3, 18, 3, G); g.rect(10, 4, 21, 5, G); g.rect(8, 6, 23, 11, G); g.set(19, 3, D) // crown of the hood, with a small peak
    g.rect(6, 10, 9, 21, G); g.rect(22, 10, 25, 21, G); g.rect(5, 21, 10, 23, G); g.rect(21, 21, 26, 23, G) // sides over the hair, falling to the shoulders
    g.rect(9, 5, 11, 10, L); g.rect(12, 3, 14, 4, L); g.rect(6, 12, 7, 21, L); g.rect(5, 22, 7, 22, L) // light
    g.rect(21, 5, 23, 11, D); g.rect(24, 11, 25, 21, D); g.rect(22, 23, 26, 23, D) // shade
    g.rect(9, 11, 22, 11, D); g.rect(9, 12, 9, 20, IN); g.rect(22, 12, 22, 20, IN) // the opening's shadow around the face
    g.rect(15, 24, 16, 24, GOLD); g.set(15, 24, '#fff3b0'); g.rect(11, 23, 20, 23, G); g.rect(11, 23, 20, 23, D) // collar and leaf clasp on the chest
  },
  // Musketeer hat: a wide navy brim turned up on one side, gold trim and a long feather sweeping back.
  grad: (g) => {
    const N = '#2f3e7a', NL = '#4a5fb0', ND = '#1f2a55'
    g.rect(11, 4, 21, 9, N); g.set(11, 4, null); g.set(21, 4, null); g.rect(12, 5, 14, 8, NL); g.rect(19, 5, 21, 9, ND) // crown
    g.rect(4, 10, 27, 11, ND); g.rect(5, 10, 26, 10, N); g.set(4, 10, null); g.set(27, 10, null) // brim
    g.rect(4, 7, 9, 9, N); g.rect(4, 7, 6, 7, NL) // turned-up side
    g.rect(11, 9, 21, 9, GOLD); g.rect(11, 9, 13, 9, '#fff3b0'); g.rect(5, 11, 26, 11, '#c99a0a') // band and trim
    g.line(19, 7, 26, 2, '#f4f4f8'); g.line(20, 7, 27, 3, '#f4f4f8'); g.line(20, 8, 27, 4, '#d8d8e6'); g.line(21, 8, 27, 5, '#d8d8e6') // feather
    g.set(26, 2, '#e5484d'); g.set(27, 3, '#e5484d'); g.set(19, 7, GOLD) // red tip and a gold pin
  },
  // Knight helmet: lit steel dome, cheek guards, a nasal bar down the face and a red plume streaming back.
  helmet: (g) => {
    g.rect(9, 6, 22, 12, '#aab4c3'); g.set(9, 6, null); g.set(22, 6, null); g.set(10, 5, null)
    g.rect(10, 6, 12, 11, '#e8edf5'); g.rect(10, 6, 11, 7, '#ffffff') // highlight
    g.rect(19, 7, 22, 12, '#7b8697'); g.rect(21, 8, 22, 12, '#5d6778') // shade
    g.rect(15, 5, 16, 12, '#cfd6e0') // ridge
    g.rect(8, 11, 23, 12, '#7b8697'); g.rect(8, 11, 23, 11, '#c5ccd8') // brow band
    g.rect(8, 13, 9, 16, '#8a95a6'); g.rect(22, 13, 23, 16, '#6b7585') // cheek guards (short, so the eyes stay visible)
    g.rect(15, 13, 16, 14, '#aab4c3'); g.rect(16, 13, 16, 14, '#8a95a6') // nasal bar
    for (const x of [10, 14, 17, 21]) g.set(x, 12, '#ffffff') // rivets
    g.rect(15, 2, 17, 4, '#d33a3a'); g.line(17, 3, 24, 5, '#d33a3a'); g.line(17, 4, 25, 8, '#a82424'); g.set(15, 2, '#f06a6a'); g.set(16, 3, '#f06a6a') // plume
  },
  // Top hat: glossy black silk with a red band, a gold buckle and a wide curled brim.
  top: (g) => {
    g.rect(10, 2, 21, 9, '#23232e'); g.rect(10, 2, 21, 2, '#3a3a4d') // crown and its flat top
    g.rect(11, 3, 12, 8, '#4a4a60'); g.set(11, 3, '#7a7a96') // shine
    g.rect(19, 3, 21, 9, '#15151c') // shade
    g.rect(10, 7, 21, 8, '#b3262c'); g.rect(10, 7, 21, 7, '#e0444a') // band
    g.rect(15, 7, 17, 8, GOLD); g.rect(16, 7, 16, 8, '#8a6a0a') // buckle
    g.rect(5, 10, 26, 11, '#15151c'); g.rect(6, 10, 25, 10, '#2a2a38'); g.set(5, 10, null); g.set(26, 10, null) // brim
  },
  santa: (g) => { g.rect(9, 11, 22, 12, '#f4f4f8'); g.rect(10, 8, 21, 10, '#d33a3a'); g.rect(12, 6, 20, 7, '#d33a3a'); g.rect(15, 4, 21, 5, '#d33a3a'); g.rect(19, 3, 23, 4, '#d33a3a'); g.rect(23, 4, 25, 6, '#f4f4f8') },
  flower: (g) => {
    g.rect(9, 9, 22, 10, '#4ea35a')
    for (const [x, c] of [[10, '#f58ac0'], [14, '#ffd23f'], [18, '#fff'], [21, '#f58ac0']] as const) { g.rect(x - 1, 7, x + 1, 9, c); g.set(x, 8, x === 14 || x === 18 ? '#e8731a' : '#ffd23f') }
  },
  straw: (g) => { g.rect(5, 10, 26, 11, '#e9c46a'); g.rect(10, 5, 21, 9, '#f4d78a'); g.rect(10, 8, 21, 8, '#c2410c'); g.rect(5, 11, 26, 11, '#c9a24d') },
  pumpkin: (g) => { g.rect(9, 6, 22, 12, '#e8731a'); g.set(9, 6, null); g.set(22, 6, null); g.rect(13, 6, 13, 12, '#b8550f'); g.rect(18, 6, 18, 12, '#b8550f'); g.rect(15, 3, 16, 5, '#3f8f3a'); g.rect(12, 9, 13, 10, '#ffd23f'); g.rect(18, 9, 19, 10, '#ffd23f') },
  // Wizard hat: a tall, bent star-spangled cone with a gold band.
  wizard: (g) => {
    const row = (y: number, a: number, b: number) => g.rect(a, y, b, y, '#5b3aa8')
    row(10, 9, 22); row(9, 10, 21); row(8, 11, 20); row(7, 12, 19); row(6, 13, 18); row(5, 14, 19); row(4, 15, 20); row(3, 17, 21); row(2, 19, 22)
    g.rect(11, 8, 13, 9, '#7a56d6'); g.rect(13, 5, 14, 6, '#7a56d6'); g.rect(19, 7, 21, 10, '#432a85'); g.rect(18, 4, 19, 6, '#432a85')
    g.rect(4, 11, 27, 12, '#432a85'); g.rect(4, 11, 27, 11, '#5b3aa8'); g.set(4, 11, null); g.set(27, 11, null) // brim
    g.rect(10, 9, 21, 9, GOLD); g.rect(10, 9, 12, 9, '#fff3b0')
    for (const [x, y] of [[14, 7], [17, 6], [12, 4]] as const) { g.set(x, y, '#ffe9a3'); g.set(x - 1, y, '#ffe9a3'); g.set(x + 1, y, '#ffe9a3'); g.set(x, y - 1, '#ffe9a3'); g.set(x, y + 1, '#ffe9a3') }
  },
  // Viking helm: a riveted iron cap with two curved bone horns and a nasal bar.
  viking: (g) => {
    g.rect(9, 6, 22, 11, '#aab4c3'); g.set(9, 6, null); g.set(22, 6, null)
    g.rect(10, 6, 12, 10, '#d8dfea'); g.rect(19, 7, 22, 11, '#7b8697')
    g.rect(9, 10, 22, 11, '#6b4423'); g.rect(9, 10, 22, 10, '#8a5a2b') // leather band
    for (const x of [11, 15, 16, 20]) g.set(x, 10, '#e0e0e0')
    g.rect(15, 11, 16, 15, '#8a95a6') // nasal bar
    g.rect(5, 8, 8, 9, '#f1e6c8'); g.rect(4, 5, 6, 7, '#f1e6c8'); g.rect(3, 2, 4, 4, '#f1e6c8'); g.rect(5, 8, 5, 9, '#fffbe6') // left horn
    g.rect(23, 8, 26, 9, '#f1e6c8'); g.rect(25, 5, 27, 7, '#f1e6c8'); g.rect(27, 2, 28, 4, '#f1e6c8'); g.rect(26, 8, 26, 9, '#cdbf9a'); g.rect(27, 5, 27, 7, '#cdbf9a')
  },
  // Pirate tricorn: black, swept-up on both sides, gold trim and a skull.
  pirate: (g) => {
    g.rect(9, 4, 22, 9, '#23232e'); g.set(9, 4, null); g.set(22, 4, null); g.rect(10, 4, 12, 8, '#3a3a4d')
    g.rect(4, 8, 27, 10, '#15151c'); g.rect(4, 7, 8, 8, '#15151c'); g.rect(23, 7, 27, 8, '#15151c'); g.set(4, 7, null); g.set(27, 7, null)
    g.rect(5, 10, 26, 10, GOLD); g.rect(5, 10, 8, 10, '#fff3b0')
    g.rect(14, 5, 17, 7, '#f4f4f8'); g.set(14, 6, '#15151c'); g.set(17, 6, '#15151c'); g.rect(15, 8, 16, 8, '#f4f4f8'); g.set(15, 7, '#cfd3dc')
  },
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

// Glints and glow on the best gear, drawn last and NOT outlined so they read as light, not as parts.
const spark = (g: Grid, x: number, y: number, c = '#ffffff', big = false) => { g.set(x, y, c); if (big) { g.set(x - 1, y, c); g.set(x + 1, y, c); g.set(x, y - 1, c); g.set(x, y + 1, c) } }
function shine(g: Grid, eq: Record<Category, string>, stance: Stance) {
  const sw = stance === 'attack' ? 6 : stance === 'guard' ? 3 : 0 // the weapon tip swings forward in the poses
  if (eq.weapon === 'iron') { spark(g, 26 + sw, 5, '#ffffff', true); spark(g, 22, 12, '#dbeafe') }
  if (eq.weapon === 'axe') { spark(g, 20, 9, '#ffb4a8', true); spark(g, 29, 11, '#ffffff') }
  if (eq.weapon === 'bow') { g.rect(25, 19, 28, 19, '#ffd23f'); g.set(29, 19, '#ffffff'); spark(g, 30, 14, '#fff3b0'); spark(g, 30, 26, '#fff3b0') } // a glowing arrow nocked
  if (eq.weapon === 'wand') { spark(g, 25 + sw, 4, '#fff3b0', true); spark(g, 20, 8, '#ffe9a3'); spark(g, 30, 13, '#ffd23f'); spark(g, 21, 15, '#ffffff') }
  if (eq.weapon === 'trident') { spark(g, 25 + sw, 3, '#d9fbff', true); spark(g, 31, 8, '#7be3f2'); spark(g, 19, 12, '#7be3f2'); spark(g, 31, 20, '#b8f3fb') }
  if (eq.shield === 'crystal') { spark(g, 4, 24, '#ffffff', true); spark(g, 8, 30, '#b8f3fb') }
  if (eq.shield === 'dragon') for (const [x, y] of [[3, 20], [6, 19], [8, 20]] as const) { g.set(x, y, '#ffd23f'); g.set(x, y - 1, '#ff7a1a') } // little flames
  if (eq.shield === 'gold') spark(g, 3, 24, '#fff7cf', true)
  if (eq.armor === 'dragon') { for (const [x, y] of [[8, 19], [23, 19], [10, 16]] as const) { g.set(x, y, '#ff7a1a'); g.set(x, y - 1, '#ffd23f') } }
  if (eq.armor === 'plate') { spark(g, 10, 24, '#ffffff'); spark(g, 21, 24, '#ffffff') }
  if (eq.costume === 'crown') { spark(g, 12, 2, '#fff3b0', true); spark(g, 20, 4, '#ffffff') }
  if (eq.costume === 'helmet') spark(g, 11, 6, '#ffffff')
  if (eq.armor === 'dragon' && eq.shield === 'dragon') for (const [x, y] of [[-2, 26], [31, 36], [-3, 36], [33, 28], [30, 14]] as const) spark(g, x, y, '#ffb03a') // a full dragon set trails embers
}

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
export function heroPixels(equipped: Record<Category, string>, stance: string = DEFAULT_STANCE, face: string = DEFAULT_FACE): { w: number; h: number; rects: PixelRect[] } {
  const pose = POSE[stanceOf(stance)]
  const swatch = (slot: Category, fallback: string) => itemFor(slot, equipped[slot])?.swatch ?? fallback
  const main = new Grid()
  for (let x = 8; x <= 23; x++) main.set(x, 41, 'rgba(0,0,0,0.16)'); for (let x = 11; x <= 20; x++) main.set(x, 42, 'rgba(0,0,0,0.16)') // ground shadow
  main.paste(cape())
  main.paste(legs(pose.spread))
  main.paste(body(equipped.armor, swatch('armor', '#7c8aa5')))
  main.paste(shield(itemFor('shield', equipped.shield) ? equipped.shield : 'wooden', swatch('shield', '#a97c50')).shifted(...pose.shield))
  const w = new Grid(); (WEAPONS[equipped.weapon] ?? WEAPONS.wooden)(w)
  const turned = w.rotated(25, 32, pose.weapon); turned.outline(); main.paste(turned) // pivots on the hand
  const hnd = new Grid(); hand(hnd); hnd.outline(); main.paste(hnd)
  main.paste(head(face))
  const h = new Grid(); (HATS[equipped.costume] ?? HATS.none)(h); if (equipped.costume !== 'none') h.outline(); main.paste(h)

  shine(main, equipped, stanceOf(stance))
  return { w: main.w, h: main.h, rects: toRects(main) }
}

/** One piece of gear drawn on its own (cropped, with a 1px margin), for the shop. Same drawings as on the hero, so what you buy is what you see. */
export function itemIcon(category: Category, key: string, swatch?: string): { w: number; h: number; rects: PixelRect[] } {
  const g = new Grid()
  if (category === 'weapon') { const w = new Grid(); (WEAPONS[key] ?? WEAPONS.wooden)(w); w.outline(); g.paste(w) }
  else if (category === 'shield') g.paste(shield(key, swatch ?? '#a97c50'))
  else if (category === 'armor') g.paste(body(key, swatch ?? '#7c8aa5'))
  else if (key === 'none') g.paste(head(DEFAULT_FACE))
  else { const h = new Grid(); (HATS[key] ?? HATS.none)(h); h.outline(); g.paste(h) }
  let x0 = g.w, y0 = g.h, x1 = -1, y1 = -1
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (g.px[y][x]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y) }
  if (x1 < 0) return { w: 1, h: 1, rects: [] }
  const c = new Grid(x1 - x0 + 3, y1 - y0 + 3, 0)
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) c.px[y - y0 + 1][x - x0 + 1] = g.px[y][x]
  return { w: c.w, h: c.h, rects: toRects(c) }
}
