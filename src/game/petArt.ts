// Pixel art for the collection. Each species has a young pet drawing and a grown-up mount drawing, recoloured by the
// potion, so 10 drawings give 60 looks. Eggs, potions and food are tiny sprites.
import { Grid, toRects, type PixelRect } from './pixelHero'
import { G, INK, OUT, WHITE, blush, eye, flame, orb, poly, ramp, smile, wing, type Ramp } from './pixelKit'
import { potion } from './petTypes'

const mix = (hex: string, to: number, amt: number) => {
  const n = parseInt(hex.slice(1), 16), ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (to - v) * amt))
  return `#${ch.map((v) => v.toString(16).padStart(2, '0')).join('')}`
}
const dark = (h: string, a = 0.25) => mix(h, 0, a), light = (h: string, a = 0.3) => mix(h, 255, a)
const GOLD = '#f4c430'

// Pets and mounts, drawn with the same shading toolkit as the critters (pixelKit). A pet is the young animal; a
// mount is the grown-up form: bigger, more majestic, and saddled. The potion recolours both through a 4-tone ramp.
export const PW = 52, PH = 44
const GROUND = 41
interface Cols { a: Ramp; b: Ramp } // body, belly
const colsOf = (potionId: string): Cols => { const p = potion(potionId) ?? potion('base')!; return { a: ramp(p.body), b: ramp(p.belly) } }

/** Four legs: the far pair darker (drawn first), the near pair after the body. */
function legs(g: G, xs: number[], top: number, w: number, r: Ramp, far: boolean, paw = r.hi) {
  for (const x of xs) { g.rect(x, top, x + w - 1, GROUND - 1, far ? r.dark : r.mid); g.rect(x, GROUND - 1, x + w - 1, GROUND, far ? r.mid : paw) }
}
function saddle(g: G, x: number, y: number, w = 9) {
  orb(g, x, y, w / 2, 2.6, ramp('#b8322a'), -4); g.line(x - w / 2 + 1, y + 2, x + w / 2 - 1, y + 2, GOLD)
  g.rect(x - 1, y + 3, x, y + 7, '#6b4423'); g.rect(x - 2, y + 7, x + 1, y + 8, GOLD) // strap and stirrup
  orb(g, x - w / 2 + 1, y - 2, 1.6, 2, ramp('#b8322a'), 0, true) // the back of the seat
}
const sparkle = (g: G, x: number, y: number, c = '#fff6a0') => { g.set(x, y, '#ffffff'); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) g.set(x + dx, y + dy, c) }

type PetDraw = (g: G, c: Cols, mount: boolean) => void
const canine = (fox: boolean): PetDraw => (g, { a, b }, m) => {
  const k = m ? 1.3 : 1, cx = m ? (fox ? 27 : 24) : 22, cy = GROUND - (m ? 13 : 9), rx = 9 * k, ry = 5.6 * k
  const sock = fox ? ramp('#3a2a22') : a
  // tail: the fox's is huge and fluffy with a white tip (three of them on the grown-up fox), the wolf's a thick plume
  const tails = fox && m ? [-70, -45, -20] : [fox ? -40 : -25]
  for (const deg of tails) {
    const ang = ((180 + deg) * Math.PI) / 180, len = (fox ? 13 : 10) * (m ? 1.1 : 1), tx = cx - rx + 2 + Math.cos(ang) * len / 2, ty = cy - 1 + Math.sin(ang) * len / 2
    orb(g, tx, ty, len / 2, (fox ? 3.6 : 2.8) * (m ? 1.15 : 1), a, deg)
    orb(g, cx - rx + 2 + Math.cos(ang) * len * 0.92, cy - 1 + Math.sin(ang) * len * 0.92, 2.4, 2.2, fox ? ramp('#ffffff') : b, deg)
  }
  legs(g, [cx - rx + 3, cx + rx - 5 * k], cy + 2, Math.round(2 * k), fox ? sock : a, true)
  orb(g, cx, cy, rx, ry, a)
  orb(g, cx + 1, cy + ry * 0.45, rx * 0.7, ry * 0.4, b, 0, true) // belly
  legs(g, [cx - rx + 6 * k, cx + rx - 2 * k], cy + 3, Math.round(2 * k), fox ? sock : a, false)
  if (m && !fox) for (let i = 0; i < 7; i++) { const ang = (-100 + i * 30) * Math.PI / 180; poly(g, [[cx + rx - 4, cy - 3], [cx + rx - 4 + Math.cos(ang) * 11, cy - 6 + Math.sin(ang) * 9], [cx + rx - 1, cy - 1]], i % 2 ? a.mid : a.dark) } // a shaggy mane
  // head
  const hx = cx + rx - 1, hy = cy - ry - (m ? 3 : 2), hr = (m ? 6.5 : 5.6)
  for (const d of [-1, 1]) { const ex = hx - 1 + d * 2.6, h = fox ? 7.5 : 6; poly(g, [[ex - 2.4, hy - hr + 2], [ex + d * 0.6, hy - hr - h + 1], [ex + 2.4, hy - hr + 2]], d < 0 ? a.mid : a.base); poly(g, [[ex - 1, hy - hr + 1], [ex + d * 0.4, hy - hr - h + 3.5], [ex + 1, hy - hr + 1]], fox ? '#3a2a22' : '#f2a0a8') }
  orb(g, hx, hy, hr, hr * 0.92, a)
  orb(g, hx + hr * 0.75, hy + 2, (m ? 4.2 : 3.4), (m ? 2.6 : 2.2), b, 6) // snout
  g.rect(hx + hr * 0.75 + (m ? 3 : 2.4), hy + 0.5, hx + hr * 0.75 + (m ? 4 : 3.2), hy + 1.5, INK) // nose
  if (fox) { orb(g, hx + 1, hy + 2.5, 3, 2.2, ramp('#ffffff'), 0, true); if (m) poly(g, [[hx - 1, hy - 4], [hx, hy - 6], [hx + 1, hy - 4]], '#e5484d') } // white cheeks; a forehead mark when grown
  eye(g, hx, hy - 2, 3, fox ? '#c07a10' : '#4a7ab8', m)
  if (m && !fox) { g.set(hx + hr * 0.75 + 1, hy + 3, WHITE); g.set(hx + hr * 0.75 + 3, hy + 3, WHITE) } // fangs
  else smile(g, hx + hr * 0.75, hy + 3, 3)
  if (!m) blush(g, hx - 2, hy + 2)
  if (m) saddle(g, cx - 2, cy - ry + 1, 10)
}

const owl: PetDraw = (g, { a, b }, m) => {
  const r = m ? 12 : 8.5, cx = 26, cy = GROUND - r - 2
  for (const x of [cx - 4, cx + 2]) { g.rect(x, GROUND - 2, x + 2, GROUND, '#f5a623'); g.set(x - 1, GROUND, '#c47a12'); g.set(x + 3, GROUND, '#c47a12') } // talons
  if (m) { wing(g, cx - r + 3, cy - 2, 17, 6, -1, a, 45); wing(g, cx + r - 3, cy - 2, 17, 6, 1, a, 45) } // wings spread wide
  orb(g, cx, cy, r, r * 1.02, a)
  orb(g, cx, cy + r * 0.38, r * 0.62, r * 0.52, b, 0, true) // chest
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3 - (i % 2); j++) { const x = cx - 3 + j * 3 + (i % 2) * 1.5, y = cy + r * 0.2 + i * 2.4; g.set(x, y, a.mid); g.set(x + 1, y + 1, a.mid) } // feather chevrons
  if (!m) { orb(g, cx - r + 1.5, cy + 1, 2.6, r * 0.55, a, 10); orb(g, cx + r - 1.5, cy + 1, 2.6, r * 0.55, a, -10) } // folded wings
  for (const d of [-1, 1]) poly(g, [[cx + d * (r * 0.45), cy - r + 2], [cx + d * (r * 0.8), cy - r - (m ? 6 : 4)], [cx + d * (r * 0.9), cy - r + 3]], a.mid) // ear tufts
  if (m) for (let i = -1; i <= 1; i++) poly(g, [[cx + i * 3 - 1, cy - r + 1], [cx + i * 3, cy - r - 4 - (i === 0 ? 2 : 0)], [cx + i * 3 + 1, cy - r + 1]], GOLD) // a feather crown
  const fr = m ? 4.6 : 3.6
  for (const d of [-1, 1]) { orb(g, cx + d * fr, cy - r * 0.25, fr, fr * 0.95, ramp(light(b.base, 0.4)), 0, true); orb(g, cx + d * fr, cy - r * 0.25, fr * 0.6, fr * 0.62, ramp('#f2a63a'), 0, true); orb(g, cx + d * fr, cy - r * 0.25, fr * 0.32, fr * 0.36, ramp(INK), 0, true); g.set(cx + d * fr - 1, cy - r * 0.25 - 1, WHITE) } // the big round eyes
  poly(g, [[cx - 1.4, cy - r * 0.05], [cx + 1.4, cy - r * 0.05], [cx, cy + r * 0.25]], '#f5a623') // beak
  if (m) saddle(g, cx, cy - r + 3, 8)
}

const slime: PetDraw = (g, { a, b }, m) => {
  const rx = m ? 15 : 10.5, ry = m ? 11 : 8, cx = 26, cy = GROUND - ry + 2
  orb(g, cx, cy, rx, ry, a)
  g.rect(cx - rx + 2, GROUND - 1, cx + rx - 2, GROUND, a.dark) // it sits flat on the ground
  for (let y = GROUND + 1; y <= cy + ry; y++) for (let x = cx - rx - 1; x <= cx + rx + 1; x++) g.set(x, y, null) // flatten the bottom
  orb(g, cx - rx * 0.45, cy - ry * 0.45, rx * 0.22, ry * 0.18, ramp('#ffffff'), -25, true) // glossy highlight
  g.set(cx - rx * 0.2, cy - ry * 0.65, '#ffffff')
  for (const [dx, dy, rr] of [[0.45, 0.3, 1.4], [0.2, 0.55, 1], [-0.55, 0.4, 1.2]] as const) { orb(g, cx + rx * dx, cy + ry * dy, rr, rr, b, 0, true); g.set(cx + rx * dx - 0.4, cy + ry * dy - 0.4, '#ffffff') } // bubbles inside
  const es = m ? 3 : 3
  eye(g, cx - 5, cy - 2, es); eye(g, cx + 3, cy - 2, es); smile(g, cx - 1, cy + 3, 3); blush(g, cx - 8, cy + 2); blush(g, cx + 6, cy + 2)
  poly(g, [[cx + rx - 4, cy + 2], [cx + rx - 2, cy + 2], [cx + rx - 3, cy + 6]], a.base) // a drip
  if (m) { // the slime king: a crown with a gem, and a cape of goo
    const top = cy - ry + 1
    poly(g, [[cx - 6, top + 2], [cx - 6, top - 4], [cx - 3, top - 1], [cx, top - 6], [cx + 3, top - 1], [cx + 6, top - 4], [cx + 6, top + 2]], GOLD)
    g.line(cx - 6, top + 2, cx + 6, top + 2, dark(GOLD, 0.3)); orb(g, cx, top - 1, 1.5, 1.5, ramp('#e5484d'), 0); g.set(cx - 1, top - 2, '#ffffff')
    saddle(g, cx + 6, cy - ry + 4, 7)
  }
}

const dragon: PetDraw = (g, { a, b }, m) => {
  const BONE = '#f4e6c0', mem = ramp(blendHex(a.base, '#5a2a6a', 0.3))
  if (!m) { // a baby dragon sitting up: round belly, stubby wings, little horns, a curled tail
    const cx = 24, cy = GROUND - 9
    orb(g, cx - 9, GROUND - 3, 6, 2.4, a, -20); poly(g, [[cx - 15, GROUND - 5], [cx - 18, GROUND - 9], [cx - 13, GROUND - 6]], BONE) // tail with a spade
    poly(g, [[cx - 3, cy - 6], [cx - 13, cy - 16], [cx - 10, cy - 8], [cx - 15, cy - 9], [cx - 8, cy - 2]], mem.base); g.line(cx - 3, cy - 6, cx - 13, cy - 16, BONE) // a stubby wing
    orb(g, cx, cy, 8, 9, a)
    orb(g, cx + 1.5, cy + 2, 5, 6, b, 0, true); for (let y = cy - 2; y <= cy + 6; y += 2) g.line(cx - 2, y, cx + 5, y, b.mid) // belly plates
    for (const x of [cx - 5, cx + 2]) { orb(g, x + 1.5, GROUND - 1, 2.8, 1.8, a); g.set(x + 3, GROUND, BONE); g.set(x + 1, GROUND, BONE) } // feet with claws
    orb(g, cx + 3, cy - 11, 6.5, 5.8, a) // head
    orb(g, cx + 8, cy - 9.5, 3.5, 2.6, a) // snout
    for (const d of [0, 3]) poly(g, [[cx - 1 + d, cy - 15], [cx - 3 + d, cy - 21], [cx + 1 + d, cy - 16]], BONE) // horns
    eye(g, cx + 3, cy - 13, 3, '#d8a020'); blush(g, cx + 1, cy - 9); g.set(cx + 11, cy - 10, INK); smile(g, cx + 7, cy - 8, 3)
    for (const [x, y] of [[cx - 4, cy - 7], [cx - 6, cy - 3]]) poly(g, [[x, y], [x - 2, y - 2], [x + 1, y - 1]], BONE) // back spikes
    return
  }
  // the grown dragon: wings up, long neck, roaring fire
  const cx = 18, cy = GROUND - 11
  batWing(g, [cx + 1, cy - 5], [[cx - 13, cy - 16], [cx - 10, cy - 23], [cx - 3, cy - 25], [cx + 5, cy - 21]], ramp(mem.dark), mem.base) // far wing, in shadow
  g.thick(cx - 6, cy - 1, cx - 12, GROUND - 6, a.mid, 5); g.thick(cx - 12, GROUND - 5, cx - 15, GROUND - 8, a.mid, 3); poly(g, [[cx - 14, GROUND - 7], [cx - 16, GROUND - 13], [cx - 12, GROUND - 10], [cx - 16, GROUND - 5]], BONE) // a thick tail ending in a spade
  legs(g, [cx - 6, cx + 6], cy + 3, 3, a, true, ramp(BONE).base)
  orb(g, cx, cy, 12, 7.5, a)
  orb(g, cx + 2, cy + 3.5, 8, 3.2, b, 0, true); for (let x = cx - 4; x <= cx + 8; x += 3) g.line(x, cy + 2, x, cy + 6, b.mid)
  legs(g, [cx - 9, cx + 8], cy + 4, 3, a, false, ramp(BONE).base)
  for (let i = 0; i < 4; i++) poly(g, [[cx - 8 + i * 4, cy - 6.5], [cx - 7 + i * 4, cy - 10], [cx - 6 + i * 4, cy - 6.5]], BONE) // spines
  g.thick(cx + 8, cy - 3, cx + 14, cy - 14, a.base, 5) // neck
  const hx = cx + 16, hy = cy - 17
  orb(g, hx, hy, 5.5, 4.6, a); orb(g, hx + 5, hy + 1.5, 4, 2.6, a)
  for (const d of [0, 3]) poly(g, [[hx - 3 + d, hy - 3], [hx - 8 + d, hy - 9], [hx - 1 + d, hy - 4]], BONE) // horns
  eye(g, hx, hy - 2, 3, '#ffe14a', true); g.line(hx + 2, hy + 3, hx + 8, hy + 4, '#8a1c2a'); g.set(hx + 4, hy + 4, WHITE); g.set(hx + 6, hy + 4, WHITE)
  flame(g, hx + 11, hy + 8, 9, 4) // fire!
  batWing(g, [cx + 4, cy - 5], [[cx - 6, cy - 18], [cx - 2, cy - 24], [cx + 5, cy - 27], [cx + 13, cy - 21]], mem, BONE) // near wing
  saddle(g, cx - 3, cy - 7, 9)
}
/** A bat wing: a bony arm along the top, fingers fanning down to the tips, the membrane between them sagging in shallow scallops. */
function batWing(g: G, sh: [number, number], tips: [number, number][], mem: Ramp, bone: string) {
  const [sx, sy] = sh
  for (let i = 0; i < tips.length - 1; i++) {
    const [ax, ay] = tips[i], [bx, by] = tips[i + 1]
    const mx = sx + ((ax + bx) / 2 - sx) * 0.84, my = sy + ((ay + by) / 2 - sy) * 0.84 // the scallop between two fingers
    poly(g, [[sx, sy], [ax, ay], [mx, my], [bx, by]], i % 2 ? mem.mid : mem.base)
  }
  const [lx, ly] = tips[tips.length - 1]
  poly(g, [[sx, sy], [lx, ly], [sx + 4, sy + 2]], mem.mid) // the last web back to the body
  for (const [tx, ty] of tips.slice(0, -1)) g.line(sx, sy, tx, ty, mem.dark) // fingers
  // the arm: shoulder up to the wrist (the highest tip), then the thumb claw
  const wi = tips.reduce((best, t, i) => (t[1] < tips[best][1] ? i : best), 0), [wx, wy] = tips[wi]
  g.thick(sx, sy, wx, wy, bone, 2); g.set(wx, wy - 1, bone); g.set(wx + 1, wy - 1, mem.hi)
  for (let i = wi + 1; i < tips.length; i++) g.line(tips[i - 1][0], tips[i - 1][1], tips[i][0], tips[i][1], bone) // the lit leading edge
}
const blendHex = (x: string, y: string, t: number) => { const A = parseInt(x.slice(1), 16), B = parseInt(y.slice(1), 16), ch = (k: number) => Math.round(((A >> k) & 255) * (1 - t) + ((B >> k) & 255) * t); return `#${[16, 8, 0].map((k) => ch(k).toString(16).padStart(2, '0')).join('')}` }

const SPRITES: Record<string, PetDraw> = { wolf: canine(false), fox: canine(true), owl, slime, dragon }
const FOX_BASE = '#e8833a' // a "base" fox keeps its orange coat

export function petPixels(speciesId: string, potionId: string, mount = false): { w: number; h: number; rects: PixelRect[] } {
  const g = new G(PW, PH)
  let c = colsOf(potionId)
  if (speciesId === 'fox' && (potionId === 'base' || !potion(potionId))) c = { a: ramp(FOX_BASE), b: ramp('#ffffff') }
  ;(SPRITES[speciesId] ?? SPRITES.slime)(g, c, mount)
  g.outline(OUT)
  if (mount) for (const [x, y] of [[4, 4], [47, 3], [44, 12]]) sparkle(g, x, y) // a grown mount shines
  return { w: g.w, h: g.h, rects: toRects(g) }
}

const EGG: Record<string, [string, string]> = { wolf: ['#b9c1cf', '#6b7686'], fox: ['#f2c28f', '#d9732f'], owl: ['#d9b98c', '#7a5230'], slime: ['#a8e6a1', '#3f9f4a'], dragon: ['#d7a3e8', '#8f3fa8'] }
/** Eggs, potions and food: small icons for the inventory. */
export function itemPixels(kind: 'egg' | 'potion' | 'food', what: string): { w: number; h: number; rects: PixelRect[] } {
  const g = new Grid(14, 16, 0)
  if (kind === 'egg') {
    const [a, b] = EGG[what] ?? EGG.wolf
    for (const [y, x0, x1] of [[2, 5, 8], [3, 4, 9], [4, 3, 10], [5, 3, 10], [6, 2, 11], [7, 2, 11], [8, 2, 11], [9, 2, 11], [10, 3, 10], [11, 3, 10], [12, 4, 9], [13, 5, 8]] as const) g.rect(x0, y, x1, y, a)
    g.rect(2, 7, 11, 8, light(a)); g.rect(3, 6, 4, 6, light(a, 0.6)); for (const [x, y] of [[5, 5], [8, 7], [4, 10], [8, 11], [7, 4]]) g.rect(x, y, x + 1, y + 1, b)
  } else if (kind === 'potion') {
    const col = (potion(what) ?? potion('base')!).body
    g.rect(5, 1, 8, 2, '#8a5a2b'); g.rect(5, 3, 8, 4, '#dfe9f2'); g.rect(3, 5, 10, 13, '#dfe9f2'); g.rect(4, 7, 9, 12, col); g.rect(4, 7, 9, 7, light(col)); g.rect(4, 11, 9, 12, dark(col)); g.rect(4, 5, 4, 9, '#ffffff')
  } else {
    g.rect(4, 4, 9, 11, '#d94b4b'); g.rect(3, 5, 10, 10, '#d94b4b'); g.rect(4, 5, 5, 7, '#f27c7c'); g.rect(8, 9, 9, 11, '#a83636'); g.rect(6, 1, 7, 3, '#6b4423'); g.rect(8, 2, 10, 3, '#4aa857')
  }
  const o = g.shifted(1, 0); o.outline()
  return { w: o.w, h: o.h, rects: toRects(o) }
}
