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

/**
 * A drawing grid in "logical" pixels with an optional resolution scale S. Shapes (orb, poly, line) are drawn at the
 * fine resolution, so curves and diagonals come out S times smoother; single-pixel details (set, rect) keep their
 * logical size as S×S blocks, so a drawing written for S=1 looks the same, only sharper. With S=1 it is exactly the
 * plain grid.
 */
export class G extends Grid {
  S: number
  constructor(w: number, h: number, S = 1) { super(w * S, h * S, 0); this.S = S }
  /** One fine pixel. */
  dot(fx: number, fy: number, c: C | null) { super.set(fx, fy, c) }
  private block(fx: number, fy: number, c: C | null) { for (let j = 0; j < this.S; j++) for (let i = 0; i < this.S; i++) super.set(fx + i, fy + j, c) }
  set(x: number, y: number, c: C | null) { this.block(Math.round(x) * this.S, Math.round(y) * this.S, c) }
  rect(x0: number, y0: number, x1: number, y1: number, c: C) {
    const S = this.S, ax = Math.round(x0) * S, ay = Math.round(y0) * S, bx = Math.round(x1) * S + S - 1, by = Math.round(y1) * S + S - 1
    for (let y = Math.min(ay, by); y <= Math.max(ay, by); y++) for (let x = Math.min(ax, bx); x <= Math.max(ax, bx); x++) super.set(x, y, c)
  }
  /** A line one logical pixel wide, stepped at the fine resolution (Bresenham), so diagonals are smooth. */
  line(x0: number, y0: number, x1: number, y1: number, c: C) {
    const S = this.S
    let x = Math.round(x0) * S, y = Math.round(y0) * S
    const ex = Math.round(x1) * S, ey = Math.round(y1) * S, dx = Math.abs(ex - x), dy = -Math.abs(ey - y), sx = x < ex ? 1 : -1, sy = y < ey ? 1 : -1
    let err = dx + dy
    for (;;) {
      this.block(x, y, c)
      if (x === ex && y === ey) break
      const e2 = 2 * err
      if (e2 >= dy) { err += dy; x += sx }
      if (e2 <= dx) { err += dx; y += sy }
    }
  }
  thick(x0: number, y0: number, x1: number, y1: number, c: C, w = 2) { for (let i = 0; i < w; i++) { this.line(x0 + i, y0, x1 + i, y1, c); this.line(x0, y0 + i, x1, y1 + i, c) } }
  /** The logical coordinate of a fine pixel's centre. */
  at(f: number) { return (f + 0.5) / this.S - 0.5 }
}

/** A filled ellipse (optionally rotated), shaded as a sphere lit from the top left. */
export function orb(g: G, cx: number, cy: number, rx: number, ry: number, r: Ramp, angle = 0, flat = false) {
  const a = (angle * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a), R = Math.max(rx, ry) + 1, S = g.S
  for (let fy = Math.floor((cy - R) * S); fy <= Math.ceil((cy + R + 1) * S); fy++) for (let fx = Math.floor((cx - R) * S); fx <= Math.ceil((cx + R + 1) * S); fx++) {
    const dx = g.at(fx) - cx, dy = g.at(fy) - cy, u = (dx * cos + dy * sin) / rx, v = (-dx * sin + dy * cos) / ry, d = u * u + v * v
    if (d > 1) continue
    if (flat) { g.dot(fx, fy, r.base); continue }
    const z = Math.sqrt(1 - d), light = 0.55 * z + 0.45 * (-(dx / rx) * 0.55 - (dy / ry) * 0.75)
    g.dot(fx, fy, light > 0.62 ? r.hi : light > 0.18 ? r.base : light > -0.18 ? r.mid : r.dark)
  }
}
/** Scanline polygon fill. */
export function poly(g: G, pts: [number, number][], c: C) {
  const ys = pts.map((p) => p[1]), S = g.S, y0 = Math.floor(Math.min(...ys) * S), y1 = Math.ceil((Math.max(...ys) + 1) * S)
  for (let fy = y0; fy <= y1; fy++) {
    const y = g.at(fy), xs: number[] = []
    for (let i = 0; i < pts.length; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length]
      if ((ay <= y && by > y) || (by <= y && ay > y)) xs.push(ax + ((y - ay) * (bx - ax)) / (by - ay))
    }
    xs.sort((a, b) => a - b)
    for (let i = 0; i + 1 < xs.length; i += 2) for (let fx = Math.ceil(xs[i] * S - 0.5); fx <= Math.floor((xs[i + 1] + 1) * S - 0.5); fx++) g.dot(fx, fy, c)
  }
}
/** A big cute eye: dark, two white highlights. size 2 = 2x3, 3 = 3x4. `look` > 0 looks right. */
export function eye(g: G, x: number, y: number, size = 3, iris?: C, angry = false) {
  const w = size, h = size + 1
  if (g.S > 1) { // at high resolution: a rounded eye with an iris, a pupil, a big shine and a small one
    const S = g.S, cx = x + (w - 1) / 2, cy = y + (h - 1) / 2
    orb(g, cx, cy, w / 2 + 0.05, h / 2 + 0.05, ramp(INK), 0, true)
    if (iris && size >= 3) { orb(g, cx, cy + h * 0.12, w * 0.4, h * 0.32, ramp(iris), 0, true); orb(g, cx + 0.1, cy + h * 0.14, w * 0.22, h * 0.2, ramp(INK), 0, true) }
    const fx = Math.round((x - 0.5) * S + S * 0.75), fy = Math.round((y - 0.5) * S + S * 0.75), big = size >= 3 ? 3 : 2
    for (let j = 0; j < big; j++) for (let i = 0; i < big; i++) if (!(big === 3 && i === 2 && j === 2)) g.dot(fx + i, fy + j, WHITE)
    if (size >= 3) g.dot(Math.round((x + w - 1) * S), Math.round((y + h - 1.6) * S), WHITE)
    if (angry) g.line(x - 1, y - 2, x + w - 1, y - 1, INK)
    return
  }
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


// ---- the polish pass: run once a creature is drawn, it adds the detail a pixel artist adds by hand -------------
export type Texture = 'feather' | 'scale' | 'crack' | 'speckle' | 'frost' | 'grain' | 'fur' | 'star' | 'none'
/** A stable pseudo-random number per pixel, so the texture is the same on every device. */
const hash = (x: number, y: number, seed = 7) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + seed; h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0 }

/**
 * Detail for a drawn creature, in four steps:
 * 1. dithering: a checker of pixels where two shades meet, so the light fades instead of stepping;
 * 2. texture on the main body colour: feathers, scales, cracks, fur, frost glints, sand grains or starlight;
 * 3. reflected light: the shadow side's very edge is a shade lighter, which makes bodies read as round;
 * 4. a coloured outline: edges facing the light get a dark tint of the body colour, the rest stay ink.
 * `ramps` are the creature's colour ramps (pixels of other colours, like eyes, are left alone);
 * `skin` is the ramp that gets the texture.
 */
export function polish(g: G, ramps: Ramp[], tex: Texture, skin: Ramp, outline = OUT) {
  const tone = new Map<string, [Ramp, number]>()
  for (const r of ramps) [r.hi, r.base, r.mid, r.dark].forEach((c, i) => { if (!tone.has(c)) tone.set(c, [r, i]) })
  const shade = (r: Ramp, i: number) => [r.hi, r.base, r.mid, r.dark][Math.max(0, Math.min(3, i))]
  const W = g.w, H = g.h, N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]]
  const snap = () => g.px.map((row) => row.slice())
  let src = snap()
  const at = (x: number, y: number) => src[y]?.[x] ?? null

  // 1. dithering
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = tone.get(at(x, y) ?? ''); if (!t || (x + y) % 2) continue
    const [r, i] = t
    if (i < 3 && N4.some(([dx, dy]) => at(x + dx, y + dy) === shade(r, i + 1))) g.px[y][x] = shade(r, i + 1)
  }
  src = snap()

  // 2. texture, only inside flat areas of the skin (never on an edge, a shade boundary or the face), so it reads as
  //    a surface and not as noise
  const skinTone = (x: number, y: number) => { const t = tone.get(at(x, y) ?? ''); return t && t[0] === skin ? t[1] : -1 }
  const inside = (x: number, y: number) => { const i = skinTone(x, y); return (i === 1 || i === 2) && N4.every(([dx, dy]) => skinTone(x + dx, y + dy) === i) }
  const darker = (x: number, y: number) => { if (inside(x, y)) g.px[y][x] = shade(skin, skinTone(x, y) + 1) }
  const lighter = (x: number, y: number, c = skin.hi) => { if (inside(x, y)) g.px[y][x] = c }
  // a staggered grid of cells, each with a U-shaped arc along its bottom (a scale or a feather) and a lit spot on top
  const cell = (x: number, y: number, cw: number, ch: number) => {
    const row = Math.floor(y / ch), u = (x + (row % 2) * (cw >> 1)) % cw, v = y % ch
    return (v === ch - 1 && u >= 2 && u <= cw - 3) || (v === ch - 2 && (u === 1 || u === cw - 2)) || (v === ch - 3 && (u === 0 || u === cw - 1))
  }
  const cellHi = (x: number, y: number, cw: number, ch: number) => { const row = Math.floor(y / ch), u = (x + (row % 2) * (cw >> 1)) % cw; return y % ch === 0 && (u === (cw >> 1) - 1 || u === cw >> 1) }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!inside(x, y)) continue
    const k = hash(x, y)
    switch (tex) {
      case 'feather': if (cell(x, y, 8, 5)) darker(x, y); else if (cellHi(x, y, 8, 5)) lighter(x, y); break // rows of overlapping feathers
      case 'scale': if (cell(x, y, 6, 4)) darker(x, y); else if (cellHi(x, y, 6, 4)) lighter(x, y); break // overlapping scales
      case 'speckle': if (k % 11 === 0) lighter(x, y); else if (k % 23 === 0) darker(x, y); break
      case 'grain': if (k % 7 === 0) darker(x, y); else if (k % 13 === 0) lighter(x, y); break
      case 'frost': if (k % 19 === 0) lighter(x, y, WHITE); break
      case 'fur': if (k % 17 === 0) { darker(x, y); darker(x + 1, y + 1) } break // short strokes of fur
      case 'star': if (k % 19 === 0) lighter(x, y, '#fff6c8'); else if (k % 41 === 0) lighter(x, y); break
      case 'crack': if (k % 97 === 0) { let cx = x, cy = y; for (let s = 0; s < 5; s++) { if (!inside(cx, cy)) break; g.px[cy][cx] = skin.dark; if (inside(cx + 1, cy)) g.px[cy][cx + 1] = skin.hi; cx += (hash(cx, cy, 3) % 3) - 1; cy += 1 } } else if (k % 29 === 0) darker(x, y); break // cracks with a lit edge
    }
  }
  // fur also shows in the silhouette: little tufts stick out of the top edge
  if (tex === 'fur') for (let y = 1; y < H; y++) for (let x = 0; x < W; x++) if (at(x, y - 1) === null && skinTone(x, y) >= 0 && hash(x, y, 5) % 3 === 0) g.px[y - 1][x] = at(x, y)
  src = snap()

  // 3. reflected light along the bottom-right edge of the shadow side
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = tone.get(at(x, y) ?? ''); if (!t || t[1] !== 3) continue
    if (at(x + 1, y) === null || at(x, y + 1) === null) g.px[y][x] = mix(t[0].dark, t[0].base, 0.45)
  }
  src = snap()

  // 4. coloured outline: tinted where it faces the light (top and left), ink elsewhere
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (at(x, y) !== null) continue
    let lit: string | null = null, any = false
    for (const [dx, dy] of N4) {
      const c = at(x + dx, y + dy); if (c === null) continue
      any = true
      const t = tone.get(c)
      if (t && (dx > 0 || dy > 0) && !lit) lit = mix(t[0].dark, outline, 0.35) // the shape lies below/right of this pixel: a lit edge
      else if (!t || dx < 0 || dy < 0) { lit = null; break } // any shadow-side contact keeps the ink
    }
    if (any && x >= 0 && y >= 0 && x < W && y < H) g.px[y][x] = lit ?? outline
  }
}
