// Critter pixel art, drawn in code: a body plan per family (blob, beast, bird, fish, serpent, bug), its type's colours and
// features (a leaf, a flame tail, ice spikes...), and each evolution bigger and fancier than the last. Shiny critters swap
// to an alternate palette. Pure: family + stage + shiny in, rectangles out.
import { Grid, toRects, type PixelRect } from './pixelHero'
import { family, TYPES, type CType } from './critters'

export const CW = 40, CH = 36
type C = string

/** Grid that accepts fractional coordinates (the body plans scale with the evolution stage). */
class RGrid extends Grid {
  set(x: number, y: number, c: C | null) { super.set(Math.round(x), Math.round(y), c) }
  line(x0: number, y0: number, x1: number, y1: number, c: C) { super.line(Math.round(x0), Math.round(y0), Math.round(x1), Math.round(y1), c) }
  rect(x0: number, y0: number, x1: number, y1: number, c: C) { super.rect(Math.round(x0), Math.round(y0), Math.round(x1), Math.round(y1), c) }
}

interface Pal { body: C; light: C; dark: C; eye: C; accent: C }
const SHINY_SHIFT: Partial<Record<CType, [C, C, C]>> = {
  leaf: ['#e0a63a', '#ffe08a', '#9a6a10'], bug: ['#e070c0', '#ffc0ea', '#8a2a70'], sky: ['#f0a0c0', '#ffe0ee', '#a04a70'], tide: ['#a070f0', '#e0c8ff', '#5a2aa0'],
  stone: ['#7fa0c0', '#c8e0f8', '#3f5a78'], spark: ['#f07070', '#ffc8c8', '#a02a2a'], frost: ['#f0c8f0', '#fff0ff', '#a070a0'], sand: ['#a0d0a0', '#e0f8e0', '#4a804a'],
  ember: ['#50b0f0', '#c0e8ff', '#1a5a9a'], magma: ['#3a3a4a', '#8a8aa0', '#15151f'], shade: ['#e0e0f0', '#ffffff', '#8080a0'], drake: ['#c0c8d8', '#ffffff', '#7a8294'],
}
function palette(type: CType, shiny: boolean): Pal {
  const t = TYPES[type], s = shiny ? SHINY_SHIFT[type] : undefined
  return { body: s?.[0] ?? t.color, light: s?.[1] ?? t.light, dark: s?.[2] ?? t.dark, eye: '#1d1726', accent: shiny ? '#fff3b0' : accentOf(type) }
}
const accentOf = (t: CType) => ({ leaf: '#2f9a3a', bug: '#f0e070', sky: '#f2c230', tide: '#ffffff', stone: '#7a6a50', spark: '#1d1726', frost: '#ffffff', sand: '#a0522d', ember: '#ffe070', magma: '#ffb03a', shade: '#f2c230', drake: '#f2c230' }[t])

function ellipse(g: Grid, cx: number, cy: number, rx: number, ry: number, c: C, shade?: C, hi?: C) {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
    const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2
    if (d > 1) continue
    let col = c
    if (shade && (y - cy) / ry > 0.45) col = shade // a darker belly line at the bottom
    if (hi && (x - cx) / rx < -0.2 && (y - cy) / ry < -0.3 && d < 0.55) col = hi // a highlight up and to the left
    g.set(x, y, col)
  }
}
const eye = (g: Grid, x: number, y: number, p: Pal, big = false) => { g.rect(x, y, x + (big ? 1 : 0), y + 1, p.eye); g.set(x, y, '#ffffff') }

function feature(g: Grid, type: CType, stage: number, hx: number, hy: number, tx: number, ty: number, p: Pal) {
  // (hx, hy) = top of the head, (tx, ty) = the tail end
  switch (type) {
    case 'leaf': g.line(hx, hy, hx, hy - 3, p.dark); ellipse(g, hx + 2, hy - 4, 2 + stage, 1.2, p.accent); if (stage > 0) ellipse(g, hx - 3, hy - 3, 2, 1, p.accent); if (stage > 1) for (const [x, y] of [[tx - 2, ty - 3], [tx + 1, ty - 4]]) g.set(x, y, '#e5484d'); break
    case 'ember': for (let i = 0; i <= 2 + stage; i++) { g.set(tx + i % 2, ty - i, i < 2 ? '#ffe070' : '#f07030'); g.set(tx + 1, ty - i, '#ff9f3a') } break
    case 'tide': g.line(hx - 1, hy, hx + 2, hy - 2 - stage, p.light); g.line(hx, hy, hx + 3, hy - 1 - stage, p.light); break
    case 'stone': for (let i = 0; i < 2 + stage; i++) g.rect(hx - 4 + i * 3, hy - 1, hx - 3 + i * 3, hy, p.dark); break
    case 'frost': for (let i = 0; i < 2 + stage; i++) { g.line(hx - 3 + i * 3, hy, hx - 3 + i * 3, hy - 2 - (i % 2) * 2, p.accent) } break
    case 'spark': g.line(tx, ty, tx + 2, ty - 3, p.accent); g.line(tx + 2, ty - 3, tx, ty - 5, p.accent); g.line(tx, ty - 5, tx + 3, ty - 8 - stage, p.body); break
    case 'sand': for (let i = 0; i < 3 + stage; i++) g.set(hx - 3 + i * 2, hy + 4 + (i % 2), p.accent); break
    case 'magma': for (let i = 0; i < 3 + stage * 2; i++) g.set(hx - 4 + i * 2, hy + 3 + (i * 7) % 4, p.accent); break
    case 'shade': for (let i = 0; i < 3; i++) g.set(tx + i, ty - i * 2, p.light); if (stage > 0) { g.set(hx, hy - 2, p.accent); g.set(hx + 1, hy - 3, p.accent) } break
    case 'drake': g.line(hx - 2, hy, hx - 4, hy - 3 - stage, p.accent); g.line(hx + 2, hy, hx + 4, hy - 3 - stage, p.accent); break
    case 'sky': g.line(hx, hy, hx - 2, hy - 3 - stage, p.accent); g.line(hx + 1, hy, hx + 1, hy - 3 - stage, p.accent); break
    case 'bug': g.line(hx - 1, hy, hx - 3, hy - 4, p.dark); g.line(hx + 1, hy, hx + 3, hy - 4, p.dark); g.set(hx - 3, hy - 5, p.accent); g.set(hx + 3, hy - 5, p.accent); break
  }
}

function draw(shape: string, type: CType, stage: number, p: Pal): Grid {
  const g = new RGrid(CW, CH, 0), k = 0.72 + stage * 0.16, base = CH - 3
  switch (shape) {
    case 'blob': {
      const rx = 7 * k + 1, ry = 6 * k + 1, cx = 20, cy = base - ry
      ellipse(g, cx, cy, rx, ry, p.body, p.dark, p.light)
      if (stage > 0) { ellipse(g, cx - rx + 1, cy + 1, 2, 2.5, p.body); ellipse(g, cx + rx - 1, cy + 1, 2, 2.5, p.body) } // little arms
      if (stage > 1) for (let i = -1; i <= 1; i++) g.set(cx + i * 3, cy - ry - 1, p.accent) // a crown of spikes
      eye(g, Math.round(cx - 3), Math.round(cy - 1), p, stage > 0); eye(g, Math.round(cx + 2), Math.round(cy - 1), p, stage > 0)
      g.line(Math.round(cx - 1), Math.round(cy + 2), Math.round(cx + 1), Math.round(cy + 2), p.dark)
      feature(g, type, stage, Math.round(cx), Math.round(cy - ry), Math.round(cx + rx), Math.round(cy), p)
      break
    }
    case 'beast': {
      const bw = 8 * k + 2, bh = 4.5 * k + 1, cx = 18, cy = base - 3 - bh, hr = 4 * k + 1.2, hx = cx + bw - 1, hy = cy - bh - 1
      for (const lx of [cx - bw + 2, cx - bw + 5, cx + bw - 5, cx + bw - 2]) g.rect(Math.round(lx), Math.round(cy + bh - 1), Math.round(lx) + 1, base, p.dark)
      ellipse(g, cx, cy, bw, bh, p.body, p.dark, p.light)
      ellipse(g, hx, hy, hr, hr, p.body, undefined, p.light)
      g.line(Math.round(hx - hr + 1), Math.round(hy - hr), Math.round(hx - hr), Math.round(hy - hr - 2 - stage), p.dark); g.line(Math.round(hx + 1), Math.round(hy - hr), Math.round(hx + 2), Math.round(hy - hr - 2 - stage), p.dark) // ears
      eye(g, Math.round(hx + 1), Math.round(hy - 1), p, stage > 0); g.set(Math.round(hx + hr), Math.round(hy + 1), p.eye)
      g.line(Math.round(cx - bw), Math.round(cy - 1), Math.round(cx - bw - 3 - stage), Math.round(cy - 4 - stage), p.body) // tail
      if (stage > 1) for (let i = 0; i < 3; i++) g.set(Math.round(cx - 4 + i * 4), Math.round(cy - bh), p.accent) // a mane of spikes
      feature(g, type, stage, Math.round(hx), Math.round(hy - hr), Math.round(cx - bw - 3 - stage), Math.round(cy - 4 - stage), p)
      break
    }
    case 'bird': {
      const r = 6 * k + 1, cx = 19, cy = base - 2 - r
      g.line(cx - 2, base - 2, cx - 2, base, p.dark); g.line(cx + 2, base - 2, cx + 2, base, p.dark)
      ellipse(g, cx, cy, r, r * 0.95, p.body, p.light, p.light)
      ellipse(g, cx - 2, cy + 1, r * 0.55, r * 0.4 + stage * 0.6, p.dark) // the wing
      if (stage > 0) ellipse(g, cx - r - 1, cy - 1, 2 + stage, 1.3, p.dark) // a wing held out
      g.rect(Math.round(cx + r), Math.round(cy - 1), Math.round(cx + r + 1 + stage), Math.round(cy), '#f2a030') // beak
      eye(g, Math.round(cx + r / 2), Math.round(cy - r / 2), p)
      g.line(Math.round(cx - r), Math.round(cy + 1), Math.round(cx - r - 3), Math.round(cy + 3 + stage), p.dark) // tail feathers
      feature(g, type, stage, Math.round(cx + 1), Math.round(cy - r), Math.round(cx - r - 3), Math.round(cy + 3), p)
      break
    }
    case 'fish': {
      const rx = 8 * k + 1, ry = 5 * k + 1, cx = 20, cy = base - 4 - ry
      g.line(Math.round(cx - rx), Math.round(cy), Math.round(cx - rx - 4), Math.round(cy - 4 - stage), p.dark); g.line(Math.round(cx - rx), Math.round(cy), Math.round(cx - rx - 4), Math.round(cy + 4 + stage), p.dark)
      g.line(Math.round(cx - rx - 4), Math.round(cy - 4 - stage), Math.round(cx - rx - 4), Math.round(cy + 4 + stage), p.dark)
      ellipse(g, cx, cy, rx, ry, p.body, p.light, p.light)
      g.line(Math.round(cx - 2), Math.round(cy - ry), Math.round(cx + 2), Math.round(cy - ry - 2 - stage), p.dark) // dorsal fin
      eye(g, Math.round(cx + rx / 2), Math.round(cy - 2), p, stage > 0)
      for (let i = 0; i < 1 + stage; i++) g.set(Math.round(cx - 2 + i * 3), Math.round(cy + 1), p.light)
      feature(g, type, stage, Math.round(cx + 2), Math.round(cy - ry), Math.round(cx - rx - 4), Math.round(cy - 2), p)
      // a few bubbles
      g.set(Math.round(cx + rx + 2), Math.round(cy - 4), '#cfe9ff'); if (stage) g.set(Math.round(cx + rx + 3), Math.round(cy - 7), '#cfe9ff')
      break
    }
    case 'serpent': {
      const segs = 5 + stage * 2, r = 2.5 * k + 1
      for (let i = 0; i < segs; i++) { const x = 6 + i * (26 / segs), y = base - r - 2 - Math.sin(i * 1.1) * 3 * k; ellipse(g, x, y, r + 0.4, r, i % 2 ? p.body : p.dark) }
      const hx = 6 + segs * (26 / segs) + 1, hy = base - r - 6 - stage * 2
      ellipse(g, hx, hy, r + 1.5, r + 1, p.body, undefined, p.light)
      eye(g, Math.round(hx + 1), Math.round(hy - 1), p, true); g.set(Math.round(hx + r + 2), Math.round(hy + 1), '#e5484d') // tongue
      if (type === 'drake' && stage > 0) { ellipse(g, hx - 10, hy - 2, 4 + stage, 2, p.light); ellipse(g, hx - 6, hy - 4, 3 + stage, 1.5, p.light) } // wings
      feature(g, type, stage, Math.round(hx), Math.round(hy - r - 1), 6, Math.round(base - r - 2), p)
      break
    }
    default: { // bug
      const r = 3.4 * k + 1, cx = 18, cy = base - 2 - r
      const wy = cy - r - 3 - stage // wings up behind the body, with eye-spots
      ellipse(g, cx - 5, wy, 4 + stage, 3 + stage * 0.8, p.light); ellipse(g, cx + 2, wy - 1, 4 + stage, 3 + stage * 0.8, p.light)
      g.set(cx - 5, wy, p.dark); g.set(cx + 2, wy - 1, p.dark); if (stage > 0) { g.set(cx - 6, wy - 1, p.accent); g.set(cx + 1, wy - 2, p.accent) }
      for (let i = 0; i < 3; i++) ellipse(g, cx - 6 + i * 5, cy, r, r, i === 2 ? p.body : p.dark)
      eye(g, cx + 5, cy - 1, p, true)
      for (let i = 0; i < 3; i++) g.line(cx - 6 + i * 5, cy + r, cx - 7 + i * 5, base, p.dark)
      feature(g, type, stage, cx + 4, Math.round(cy - r), cx - 9, cy, p)
    }
  }
  g.outline('#1d1726')
  return g
}

const cache = new Map<string, { w: number; h: number; rects: PixelRect[] }>()
export function critterPixels(familyId: string, stage: number, shiny = false) {
  const key = `${familyId}:${stage}:${shiny}`
  const hit = cache.get(key); if (hit) return hit
  const f = family(familyId)
  const out = f ? { w: CW, h: CH, rects: toRects(draw(f.shape, f.type, stage, palette(f.type, shiny))) } : { w: CW, h: CH, rects: [] }
  cache.set(key, out); return out
}
