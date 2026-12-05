// Pixel art for the collection. Each species is ONE drawing recoloured by the potion, so 5 drawings give 30 pets. A mount is
// the same animal with a saddle. Eggs, potions and food are tiny sprites. Same Grid + auto outline as the hero.
import { Grid, toRects, type PixelRect } from './pixelHero'
import { potion } from './petTypes'

const mix = (hex: string, to: number, amt: number) => {
  const n = parseInt(hex.slice(1), 16), ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (to - v) * amt))
  return `#${ch.map((v) => v.toString(16).padStart(2, '0')).join('')}`
}
const dark = (h: string, a = 0.25) => mix(h, 0, a), light = (h: string, a = 0.3) => mix(h, 255, a)
const EYE = '#241c30', NOSE = '#2a2233', GOLD = '#f4c430'

interface Pal { body: string; shade: string; light: string; belly: string }
const palette = (potionId: string): Pal => { const p = potion(potionId) ?? potion('base')!; return { body: p.body, shade: dark(p.body), light: light(p.body), belly: p.belly } }

// A four-legged body facing right, lit from above: the base for wolf, fox and dragon.
function quad(g: Grid, c: Pal) {
  g.rect(3, 7, 13, 11, c.body); g.rect(3, 7, 13, 8, c.light); g.rect(4, 10, 12, 11, c.belly)
  g.rect(4, 12, 5, 15, c.shade); g.rect(7, 12, 8, 15, c.body); g.rect(10, 12, 11, 15, c.shade); g.rect(12, 12, 13, 15, c.body)
  g.rect(4, 15, 5, 15, dark(c.shade)); g.rect(7, 15, 8, 15, dark(c.body)); g.rect(10, 15, 11, 15, dark(c.shade)); g.rect(12, 15, 13, 15, dark(c.body))
  g.rect(11, 5, 14, 10, c.body) // neck
}
const head = (g: Grid, c: Pal, snout = 3) => {
  g.rect(12, 3, 17, 9, c.body); g.rect(12, 3, 17, 4, c.light); g.rect(17, 6, 17 + snout, 9, c.belly); g.rect(18 + snout - 1, 6, 18 + snout - 1, 7, NOSE)
  g.set(15, 5, EYE); g.set(15, 4, '#ffffff'); g.rect(16 + snout - 1, 9, 16 + snout, 9, dark(c.belly, 0.35))
}

const SPRITES: Record<string, (g: Grid, c: Pal) => void> = {
  wolf: (g, c) => {
    g.rect(0, 5, 3, 8, c.shade); g.rect(0, 4, 1, 5, c.body); g.rect(1, 8, 3, 9, c.shade) // tail
    quad(g, c); head(g, c, 3)
    g.rect(12, 0, 13, 3, c.body); g.rect(16, 0, 17, 3, c.shade); g.set(13, 2, '#f2a0a8'); g.set(16, 2, '#f2a0a8') // ears
    g.rect(11, 8, 13, 9, c.belly) // ruff
  },
  fox: (g, c) => {
    const orange = potion('base') && c.body === palette('base').body ? '#e8833a' : c.body
    const cc: Pal = { ...c, body: orange, shade: dark(orange), light: light(orange), belly: '#ffffff' }
    g.rect(0, 4, 4, 9, cc.body); g.rect(0, 4, 4, 5, cc.light); g.rect(1, 8, 4, 9, cc.shade); g.rect(0, 4, 1, 6, '#ffffff') // bushy tail with a white tip
    quad(g, cc); head(g, cc, 3)
    g.rect(12, 0, 13, 3, cc.body); g.rect(16, 0, 17, 3, cc.body); g.rect(12, 0, 13, 1, '#3a2a22'); g.rect(16, 0, 17, 1, '#3a2a22')
    g.rect(11, 9, 14, 11, '#ffffff'); g.rect(4, 12, 5, 15, '#3a2a22'); g.rect(10, 12, 11, 15, '#3a2a22')
  },
  owl: (g, c) => {
    g.rect(4, 3, 15, 13, c.body); g.rect(5, 2, 14, 2, c.body); g.rect(5, 14, 14, 14, c.shade); g.rect(4, 3, 15, 4, c.light)
    g.rect(2, 6, 3, 12, c.shade); g.rect(16, 6, 17, 12, c.shade) // wings
    g.rect(7, 8, 12, 13, c.belly); for (const [x, y] of [[8, 9], [11, 9], [9, 11], [10, 11]]) g.set(x, y, c.body) // feather chevrons
    g.rect(4, 0, 5, 2, c.shade); g.rect(14, 0, 15, 2, c.shade) // ear tufts
    g.rect(5, 4, 9, 8, '#ffffff'); g.rect(10, 4, 14, 8, '#ffffff'); g.rect(7, 5, 8, 7, EYE); g.rect(11, 5, 12, 7, EYE); g.set(7, 5, '#ffffff'); g.set(11, 5, '#ffffff')
    g.rect(9, 8, 10, 10, '#f5a623'); g.rect(6, 15, 8, 15, '#f5a623'); g.rect(11, 15, 13, 15, '#f5a623')
  },
  slime: (g, c) => {
    const rows: [number, number, number][] = [[6, 6, 13], [7, 4, 15], [8, 3, 16], [9, 2, 17], [10, 2, 17], [11, 1, 18], [12, 1, 18], [13, 1, 18], [14, 2, 17], [15, 3, 16]]
    for (const [y, x0, x1] of rows) g.rect(x0, y, x1, y, y >= 13 ? c.shade : c.body)
    g.rect(5, 8, 7, 9, c.light); g.rect(5, 10, 5, 10, c.light); g.set(8, 7, light(c.light))
    g.rect(6, 10, 7, 12, EYE); g.rect(12, 10, 13, 12, EYE); g.set(6, 10, '#ffffff'); g.set(12, 10, '#ffffff'); g.rect(9, 13, 11, 13, EYE); g.set(8, 12, EYE); g.set(12, 12, EYE)
    g.set(15, 12, c.belly); g.set(4, 13, c.belly)
  },
  dragon: (g, c) => {
    const BONE = '#f4e6c0'
    // wing first (behind the body): a membrane stretched between three bones
    for (const [y, x0, x1] of [[1, 2, 9], [2, 2, 9], [3, 3, 10], [4, 3, 10], [5, 4, 10], [6, 5, 10], [7, 5, 10]] as const) g.rect(x0, y, x1, y, c.shade)
    g.rect(3, 2, 8, 3, dark(c.shade, 0.15)); g.line(4, 8, 2, 1, c.light); g.line(6, 8, 6, 1, c.light); g.line(8, 8, 9, 1, c.light)
    // tail curling up behind, with a spade tip and spikes
    g.rect(0, 11, 4, 12, c.body); g.rect(0, 9, 1, 10, c.body); g.rect(0, 12, 3, 13, c.shade); g.rect(0, 7, 1, 8, c.light); g.set(2, 8, BONE); g.set(3, 10, BONE)
    // body, belly scales, legs with claws
    for (const [y, x0, x1] of [[8, 5, 11], [9, 4, 12], [10, 3, 13], [11, 3, 13], [12, 3, 13], [13, 4, 12], [14, 5, 11]] as const) g.rect(x0, y, x1, y, c.body)
    g.rect(5, 8, 11, 9, c.light); g.rect(5, 12, 12, 14, c.belly); for (let x = 6; x <= 12; x += 2) g.rect(x, 12, x, 14, light(c.belly, 0.4))
    g.rect(4, 14, 6, 16, c.shade); g.rect(10, 14, 12, 16, c.body); g.rect(4, 16, 6, 16, BONE); g.rect(10, 16, 13, 16, BONE)
    for (const x of [5, 7, 9]) g.set(x, 7, BONE) // back spikes
    // neck and head
    g.rect(11, 4, 14, 10, c.body); g.rect(11, 4, 12, 8, c.light); g.rect(12, 3, 18, 7, c.body); g.rect(12, 3, 18, 4, c.light)
    g.rect(17, 4, 21, 7, c.body); g.rect(17, 7, 20, 8, c.belly); g.rect(21, 4, 21, 5, c.light); g.set(20, 4, NOSE)
    g.rect(15, 3, 16, 4, '#ffd23f'); g.set(16, 4, EYE); g.rect(11, 9, 13, 10, c.belly)
    g.rect(13, 0, 13, 2, BONE); g.rect(15, 0, 15, 1, BONE); g.set(12, 0, BONE)
    g.rect(22, 5, 23, 6, '#ff9f1c'); g.set(24, 4, '#ffd166'); g.set(24, 6, '#ff7a1c') // a puff of flame
  },
}
// Where a saddle sits on each animal (x, y of its top-left corner).
const SADDLE: Record<string, [number, number]> = { wolf: [6, 6], fox: [6, 6], dragon: [6, 8], owl: [7, 1], slime: [7, 5] }

export function petPixels(speciesId: string, potionId: string, mount = false): { w: number; h: number; rects: PixelRect[] } {
  const drawn = new Grid(31, 22, 0), c = palette(potionId)
  ;(SPRITES[speciesId] ?? SPRITES.slime)(drawn, c)
  if (mount) {
    const [x, y] = SADDLE[speciesId] ?? SADDLE.slime
    drawn.rect(x, y, x + 3, y + 1, '#c0392b'); drawn.rect(x, y + 2, x + 3, y + 2, GOLD); drawn.rect(x + 1, y, x + 2, y, '#e5675e')
  }
  const g = drawn.shifted(3, 3); g.outline()
  if (mount) for (const [x, y] of [[4, 2], [22, 2], [13, 1]]) g.set(x + 3, y, GOLD) // a few stars mark a grown mount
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
