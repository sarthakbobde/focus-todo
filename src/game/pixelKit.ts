// Shared pixel-art toolkit for creatures (critters and pets): a rounding Grid, spheres shaded from the top-left,
// polygons, big shiny eyes, leaves, flames, crystals, bolts and feathered wings.
import { Grid } from './pixelHero'

export type C = string
export const OUT = '#231a33', INK = '#1a1426', WHITE = '#ffffff', BLUSH = '#ff8fa3'

// ---- colour helpers
export const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))
export const mix = (a: string, b: string, t: number) => '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, '0')).join('')
export interface Ramp { hi: C; base: C; mid: C; dark: C }
export const ramp = (base: C): Ramp => ({ hi: mix(base, '#ffffff', 0.42), base, mid: mix(base, '#000000', 0.18), dark: mix(base, '#120a20', 0.42) })

export class G extends Grid {
  constructor(w: number, h: number) { super(w, h, 0) }
  set(x: number, y: number, c: C | null) { super.set(Math.round(x), Math.round(y), c) }
  line(x0: number, y0: number, x1: number, y1: number, c: C) { super.line(Math.round(x0), Math.round(y0), Math.round(x1), Math.round(y1), c) }
  rect(x0: number, y0: number, x1: number, y1: number, c: C) { super.rect(Math.round(x0), Math.round(y0), Math.round(x1), Math.round(y1), c) }
  thick(x0: number, y0: number, x1: number, y1: number, c: C, w = 2) { for (let i = 0; i < w; i++) { this.line(x0 + i, y0, x1 + i, y1, c); this.line(x0, y0 + i, x1, y1 + i, c) } }
}

/** A filled ellipse (optionally rotated), shaded as a sphere lit from the top left. */
export function orb(g: G, cx: number, cy: number, rx: number, ry: number, r: Ramp, angle = 0, flat = false) {
  const a = (angle * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a), R = Math.max(rx, ry) + 1
  for (let y = Math.floor(cy - R); y <= Math.ceil(cy + R); y++) for (let x = Math.floor(cx - R); x <= Math.ceil(cx + R); x++) {
    const dx = x - cx, dy = y - cy, u = (dx * cos + dy * sin) / rx, v = (-dx * sin + dy * cos) / ry, d = u * u + v * v
    if (d > 1) continue
    if (flat) { g.set(x, y, r.base); continue }
    const z = Math.sqrt(1 - d), light = 0.55 * z + 0.45 * (-(dx / rx) * 0.55 - (dy / ry) * 0.75)
    g.set(x, y, light > 0.62 ? r.hi : light > 0.18 ? r.base : light > -0.18 ? r.mid : r.dark)
  }
}
/** Scanline polygon fill. */
export function poly(g: G, pts: [number, number][], c: C) {
  const ys = pts.map((p) => p[1]), y0 = Math.floor(Math.min(...ys)), y1 = Math.ceil(Math.max(...ys))
  for (let y = y0; y <= y1; y++) {
    const xs: number[] = []
    for (let i = 0; i < pts.length; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length]
      if ((ay <= y && by > y) || (by <= y && ay > y)) xs.push(ax + ((y - ay) * (bx - ax)) / (by - ay))
    }
    xs.sort((a, b) => a - b)
    for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.ceil(xs[i] - 0.5); x <= Math.floor(xs[i + 1] + 0.5); x++) g.set(x, y, c)
  }
}
/** A big cute eye: dark, two white highlights. size 2 = 2x3, 3 = 3x4. `look` > 0 looks right. */
export function eye(g: G, x: number, y: number, size = 3, iris?: C, angry = false) {
  const w = size, h = size + 1
  g.rect(x, y, x + w - 1, y + h - 1, INK)
  if (iris && size >= 3) g.rect(x, y + 1, x + w - 1, y + h - 1, iris)
  if (iris && size >= 3) g.rect(x + 1, y + 2, x + w - 1, y + h - 1, INK)
  g.set(x, y, WHITE); if (size >= 3) g.set(x + w - 1, y + h - 2, WHITE)
  if (angry) g.line(x - 1, y - 2, x + w - 1, y - 1, INK)
}
export const blush = (g: G, x: number, y: number) => { g.set(x, y, BLUSH); g.set(x + 1, y, BLUSH) }
export const smile = (g: G, x: number, y: number, w = 3) => { g.set(x, y, INK); g.line(x + 1, y + 1, x + w - 2, y + 1, INK); g.set(x + w - 1, y, INK) }
/** A leaf from (x, y) pointing at `deg`, length `len`, with a vein. */
export function leaf(g: G, x: number, y: number, len: number, deg: number, r: Ramp) {
  const a = (deg * Math.PI) / 180
  orb(g, x + (Math.cos(a) * len) / 2, y + (Math.sin(a) * len) / 2, len / 2, Math.max(1.2, len / 4.2), r, deg)
  g.line(x, y, x + Math.cos(a) * len * 0.8, y + Math.sin(a) * len * 0.8, r.dark)
}
/** A flame with a hot core, base at (x, y), height h. */
export function flame(g: G, x: number, y: number, h: number, w: number, cols = ['#d8361f', '#ff8a1e', '#ffd84a', '#fff6c8']) {
  for (let i = 0; i < cols.length; i++) {
    const k = 1 - i * 0.24, hh = h * k, ww = w * k
    poly(g, [[x - ww, y], [x - ww * 0.8, y - hh * 0.45], [x - ww * 0.2, y - hh * 0.8], [x + ww * 0.15, y - hh], [x + ww * 0.45, y - hh * 0.55], [x + ww, y - hh * 0.3], [x + ww, y]], cols[i])
  }
}
/** An ice crystal: a tall diamond, light on the left half. */
export function crystal(g: G, x: number, y: number, h: number, w: number, light = '#f2fdff', dark = '#7fcbe6') {
  poly(g, [[x, y - h], [x + w, y - h * 0.35], [x, y], [x - w, y - h * 0.35]], dark)
  poly(g, [[x, y - h], [x, y], [x - w, y - h * 0.35]], light)
}
/** A lightning bolt from (x, y) upwards. */
export function bolt(g: G, x: number, y: number, s: number, c: C, edge: C) {
  const pts: [number, number][] = [[x, y], [x + 2 * s, y - 3 * s], [x + 0.6 * s, y - 3.2 * s], [x + 2.6 * s, y - 6.5 * s], [x - 0.2 * s, y - 3.6 * s], [x + 1.2 * s, y - 3.4 * s]]
  poly(g, pts, edge); poly(g, pts.map(([px, py]) => [px + (px > x + s ? -0.6 : 0.6), py + 0.6] as [number, number]), c)
}
/** A feathered wing: `n` overlapping feathers fanning from the shoulder (x, y). dir -1 = left. */
export function wing(g: G, x: number, y: number, len: number, n: number, dir: number, r: Ramp, lift = 30) {
  for (let i = n - 1; i >= 0; i--) {
    const deg = dir < 0 ? 180 + lift - i * (lift + 25) / n : -lift + i * (lift + 25) / n
    const a = (deg * Math.PI) / 180, l = len * (1 - i * 0.12)
    orb(g, x + (Math.cos(a) * l) / 2, y + (Math.sin(a) * l) / 2, l / 2, 1.8, i % 2 ? r : ramp(r.hi), deg, true)
  }
}

