// Critter pixel art, drawn in code. Every family has its own hand-built design (not a shared template), drawn with a
// small toolkit: shaded ellipses lit from the top left, big shiny eyes, leaves, flames, crystals, wings and bolts.
// Each evolution is bigger and more dramatic, and a shiny swaps to its own palette. Pure: family + stage + shiny in,
// rectangles out (so it is cheap to cache and identical on every device).
import { toRects, type PixelRect } from './pixelHero'
import { G, INK, OUT, WHITE, blush, bolt, crystal, eye, flame, leaf, mix, orb, poly, ramp, smile, wing, type C, type Ramp } from './pixelKit'

export const CW = 48, CH = 44
type Draw = (g: G, stage: number, c: FamCols) => void
interface FamCols { a: Ramp; b: Ramp; c: Ramp } // main, secondary, accent

const twinkle = (g: G, x: number, y: number, core: C, glow: C) => { g.set(x, y, core); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) g.set(x + dx, y + dy, glow) }

// ---- the twelve families ---------------------------------------------------------------------------------------

const sprout: Draw = (g, s, { a, b, c }) => { // Leaf: a bulb with a sprout -> a leafy imp -> a walking bramble king
  const base = 41, r = [7.5, 9.5, 12][s], cx = 24, cy = base - r
  if (s >= 1) { orb(g, cx - r + 1, base - 1, 3, 2, a); orb(g, cx + r - 2, base - 1, 3, 2, a) } // feet
  if (s === 2) { for (const d of [-1, 1]) leaf(g, cx + d * 4, cy - r + 4, 12, d < 0 ? 215 : -35, ramp(b.dark)) } // a cape of big leaves behind
  if (s === 2) { for (const [x, y, d] of [[cx - r - 2, cy - 2, 200], [cx + r + 1, cy - 3, -20]] as const) leaf(g, x, y, 8, d, b) } // leafy arms
  if (s >= 1) for (const x of [cx - r + 1, cx + r - 2]) for (const k of [-2, 0, 2]) g.set(x + k, base, s === 2 ? c.dark : a.dark) // toes (root toes when grown)
  orb(g, cx, cy, r + 0.5, r, a)
  orb(g, cx, cy + r * 0.45, r * 0.62, r * 0.42, ramp(mix(a.base, '#fff6d0', 0.55)), 0, true) // pale belly
  if (s === 0) { g.line(cx, cy - r, cx, cy - r - 3, b.dark); leaf(g, cx, cy - r - 3, 6, -35, b); leaf(g, cx, cy - r - 2, 4, 210, b) }
  if (s === 1) {
    for (const [d, l] of [[-70, 8], [-30, 7], [-115, 7], [-150, 6]] as const) leaf(g, cx, cy - r + 1, l, d, b)
    for (const d of [-1, 1]) { poly(g, [[cx + d * (r - 0.5), cy], [cx + d * (r + 2.5), cy + 1], [cx + d * (r - 0.5), cy + 2.5]], c.base); g.line(cx + d * (r - 1), cy + 4, cx + d * (r + 2), cy + 7, b.base); g.set(cx + d * (r + 3), cy + 6, b.hi) } // thorns and vine tendrils
    for (const [x, y] of [[cx - 6, cy - 4], [cx + 6, cy - 5]]) { orb(g, x, y, 1.6, 1, ramp(a.mid), 30, true) } // leaf-shaped spots
  }
  if (s === 2) {
    for (const [d, l] of [[-90, 10], [-55, 9], [-125, 9], [-20, 8], [-160, 8]] as const) leaf(g, cx, cy - r + 2, l, d, b)
    for (const [x, y] of [[cx - 6, cy - r - 5], [cx + 7, cy - r - 4], [cx, cy - r - 8]]) { orb(g, x, y, 2, 2, ramp('#ff6f91')); g.set(x, y, '#ffe27a') } // flowers
    for (const x of [cx - r + 2, cx + r - 3]) g.set(x, cy + 2, c.base) // thorns
    for (let y = cy + 3; y <= cy + r * 0.8; y += 2) g.line(cx - 4, y, cx + 4, y, mix(a.base, '#a8743a', 0.45)) // bark plates on the belly
    for (let i = 0; i <= 8; i++) { const x = cx - r + 1 + i * (2 * r - 2) / 8, y = cy + 1 + Math.sin(i * 1.1) * 2; g.set(x, y, b.dark); g.set(x, y + 1, b.dark); if (i % 2) g.set(x, y - 1, c.base) } // a thorny vine wrapped around
  }
  const ey = cy - (s === 2 ? 2 : 1), es = s === 0 ? 2 : 3
  eye(g, cx - 4 - (es - 2), ey, es, undefined, s === 2); eye(g, cx + 3, ey, es, undefined, s === 2)
  blush(g, cx - 7, ey + es + 1); blush(g, cx + 5, ey + es + 1); smile(g, cx - 1, ey + es + 1)
}

const moth: Draw = (g, s, { a, b, c }) => { // Bug: a fuzzy moth -> silk wings with eye-spots -> four glowing moon wings
  const cx = 24, cy = [30, 28, 26][s], wr = [7, 9.5, 12][s]
  const spot = (x: number, y: number, rr: number) => { orb(g, x, y, rr, rr, c, 0, true); orb(g, x, y, rr * 0.5, rr * 0.5, ramp(INK), 0, true); g.set(x - rr * 0.3, y - rr * 0.3, WHITE) }
  if (s === 2) { orb(g, cx - 9, cy + 6, wr * 0.75, wr * 0.5, b, -30); orb(g, cx + 9, cy + 6, wr * 0.75, wr * 0.5, b, 30) } // hind wings
  orb(g, cx - wr * 0.85, cy - 3, wr, wr * 0.72, b, 20); orb(g, cx + wr * 0.85, cy - 3, wr, wr * 0.72, b, -20)
  if (s >= 1) for (const d of [-1, 1]) for (const k of [-0.5, 0.1, 0.6]) g.line(cx + d * 3, cy - 2, cx + d * wr * 1.6, cy - 3 + k * wr * 1.1, b.dark) // wing veins
  if (s === 2) for (const d of [-1, 1]) for (let i = 0; i < 6; i++) { const t = -1.9 + i * 0.6; g.set(cx + d * (wr * 0.85 + Math.cos(t) * wr * 0.9), cy - 3 + Math.sin(t) * wr * 0.62, i % 2 ? c.hi : WHITE) } // dotted wing edges
  if (s >= 1) { spot(cx - wr, cy - 4, s === 2 ? 3 : 2.2); spot(cx + wr, cy - 4, s === 2 ? 3 : 2.2) }
  if (s === 2) { for (const d of [-1, 1]) { orb(g, cx + d * wr, cy - 4, 2.2, 2.2, ramp('#fff6c8'), 0, true); orb(g, cx + d * wr + 1, cy - 5, 1.8, 1.8, ramp(c.base), 0, true) } } // moon marks over the eye-spots
  if (s === 2) for (const [x, y] of [[cx - 17, cy - 12], [cx + 17, cy - 13], [cx - 19, cy + 4], [cx + 18, cy + 5]]) twinkle(g, x, y, WHITE, '#fff6a0') // glowing dust
  orb(g, cx, cy + 3, 3.4 + s * 0.6, 6 + s, a) // body
  for (let i = 0; i < 3 + s; i++) g.line(cx - 3, cy + 1 + i * 2, cx + 3, cy + 1 + i * 2, a.mid)
  if (s >= 1) for (let i = 0; i < 7; i++) orb(g, cx - 6 + i * 2, cy + 1 + (i % 2), 1.4, 1.2, ramp(mix(a.base, '#ffffff', 0.6)), 0, true) // a fluffy collar
  orb(g, cx, cy - 4, 5 + s * 0.6, 4.6 + s * 0.4, ramp(mix(a.base, '#ffffff', 0.4))) // fluffy head
  for (const d of [-1, 1]) {
    g.line(cx + d * 2, cy - 8, cx + d * (5 + s), cy - 13 - s * 2, INK); orb(g, cx + d * (5 + s), cy - 13 - s * 2, 1.5, 1.5, c, 0, true)
    if (s >= 1) for (let k = 1; k <= 2 + s; k++) { const t = k / (3 + s), x = cx + d * (2 + (3 + s) * t), y = cy - 8 - (5 + s * 2) * t; g.set(x + d, y + 1, a.dark) } // feathered antennae
  }
  eye(g, cx - 4, cy - 5, 3, '#4a2a7a'); eye(g, cx + 2, cy - 5, 3, '#4a2a7a'); blush(g, cx - 5, cy - 1); blush(g, cx + 4, cy - 1)
  for (let i = 0; i < 3; i++) g.line(cx - 3 + i * 3, cy + 9 + s, cx - 4 + i * 3, cy + 12 + s, INK) // little legs
}

const chirp: Draw = (g, s, { a, b, c }) => { // Sky: a round chick -> a crested hawk -> a storm eagle, wings spread
  const base = 41, r = [7, 8.5, 9.5][s], cx = 22, cy = base - r - 2
  for (const x of [cx - 3, cx + 2]) { g.line(x, base - 3, x, base, '#e8a030'); g.line(x - 1, base, x + 1, base, '#e8a030') }
  if (s === 2) {
    wing(g, cx - 4, cy - 2, 16, 5, -1, b, 40); wing(g, cx + 5, cy - 3, 15, 5, 1, b, 40)
    for (const [x, y] of [[cx - 18, cy - 9], [cx - 15, cy - 14], [cx + 18, cy - 10], [cx + 15, cy - 15]]) { g.set(x, y, c.base); g.set(x + 1, y, c.hi) } // gold-tipped feathers
  }
  orb(g, cx - r + 1, cy + 3, 4, 2, b, -25) // tail
  if (s >= 1) { orb(g, cx - r - 1, cy + 5, 5, 1.6, b, -15); orb(g, cx - r, cy + 1, 4, 1.4, ramp(c.base), -35) }
  orb(g, cx, cy, r, r * 0.95, a)
  orb(g, cx + 1, cy + r * 0.4, r * 0.6, r * 0.45, ramp('#fff4dc'), 0, true) // belly
  if (s < 2) orb(g, cx - 2, cy + 2, r * 0.55, r * 0.35, b, 25) // folded wing
  if (s === 1) for (let i = 0; i < 3; i++) g.line(cx - 5 + i * 2, cy + 1 + i, cx - 2 + i * 2, cy + 3 + i, b.dark) // feather lines on the wing
  if (s === 2) for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const x = cx - 1 + j * 4 + (i % 2) * 2, y = cy + r * 0.25 + i * 2; g.set(x, y, '#e0cfa8'); g.set(x + 1, y + 1, '#e0cfa8'); g.set(x + 2, y, '#e0cfa8') } // chest chevrons
  if (s >= 1) for (const x of [cx - 3, cx + 2]) { g.set(x - 1, base, INK); g.set(x + 2, base, INK) } // talons
  // crest
  if (s === 0) { g.line(cx + 1, cy - r, cx - 1, cy - r - 3, b.dark); g.line(cx + 2, cy - r, cx + 2, cy - r - 2, b.dark) }
  else for (let i = 0; i < 2 + s; i++) orb(g, cx - 1 - i * 2, cy - r - 2 - i, 4 + s, 1.1, i ? b : ramp(c.base), -150 + i * 12, true)
  // beak and face
  poly(g, [[cx + r - 1, cy - 2], [cx + r + 3 + s, cy], [cx + r - 1, cy + 1]], '#f2a030'); g.set(cx + r, cy, '#b86a10')
  if (s >= 1) g.line(cx + 5, cy - 2, cx + 7, cy - 4, b.dark) // an eye stripe
  eye(g, cx + 2, cy - 3, s === 0 ? 3 : 3, undefined, s === 2); blush(g, cx + 1, cy + 2)
  if (s === 2) for (const [x, y] of [[cx - 13, cy + 6], [cx + 13, cy + 4]]) { g.line(x, y, x + 2, y + 2, c.base); g.line(x + 2, y + 2, x, y + 4, c.base) } // crackles of lightning
}

const puddle: Draw = (g, s, { a, b, c }) => { // Tide: a bubbly tadpole fish -> a frilled ripple fish -> a crowned sea king
  const cx = 26, cy = [30, 29, 27][s], rx = [8, 10, 12][s], ry = [6.5, 7.5, 9][s]
  const tail = (k: number) => {
    poly(g, [[cx - rx + 1, cy], [cx - rx - 6 - k, cy - 5 - k], [cx - rx - 4 - k, cy], [cx - rx - 6 - k, cy + 5 + k]], b.base); g.line(cx - rx - 5 - k, cy - 4 - k, cx - rx - 3 - k, cy, b.dark)
    if (s >= 1) { g.line(cx - rx - 5 - k, cy + 4 + k, cx - rx - 3 - k, cy, b.dark); g.line(cx - rx, cy, cx - rx - 4 - k, cy - 2, b.hi) } // fin rays
  }
  tail(s * 2)
  if (s >= 1) { poly(g, [[cx - 3, cy - ry + 1], [cx + 1, cy - ry - 4 - s * 2], [cx + 5, cy - ry + 1]], b.base); poly(g, [[cx - 1, cy + ry - 1], [cx + 2, cy + ry + 3], [cx + 5, cy + ry - 1]], b.base) }
  orb(g, cx, cy, rx, ry, a)
  orb(g, cx + 2, cy + ry * 0.45, rx * 0.65, ry * 0.4, ramp('#e6f6ff'), 0, true)
  for (let i = 0; i < 2 + s; i++) g.set(cx - 4 + i * 3, cy - 1 + (i % 2), a.hi) // shine dots
  if (s >= 1) for (let i = 0; i < 4 + s * 2; i++) { const x = cx - rx + 4 + (i % (2 + s)) * 3, y = cy - 4 + Math.floor(i / (2 + s)) * 3; g.set(x, y, a.mid); g.set(x + 1, y + 1, a.mid) } // scales
  if (s >= 1) g.line(cx - rx + 3, cy + 1, cx + rx - 6, cy + 1, a.mid) // the lateral line
  if (s === 2) for (let i = 0; i < 7; i++) { const x = cx - 6 + i * 2, y = cy + ry * 0.55 + Math.sin((i / 6) * Math.PI) * 2.5; orb(g, x, y, 1, 1, ramp('#fff8f0'), 0, true); g.set(x, y, WHITE) } // a pearl necklace
  if (s === 2) { for (let i = 0; i < 3; i++) poly(g, [[cx - 2 + i * 3, cy - ry + 1], [cx - 1 + i * 3, cy - ry - 4 - (i === 1 ? 2 : 0)], [cx + i * 3, cy - ry + 1]], c.base); g.set(cx + 2, cy - ry - 1, '#e5484d'); g.set(cx + 2, cy - ry, '#ff8a8a') } // crown with a ruby
  if (s >= 1) { g.line(cx + rx - 2, cy + 2, cx + rx + 1, cy + 5, b.dark); g.set(cx + rx + 1, cy + 6, b.base) } // a whisker barbel
  eye(g, cx + rx * 0.35, cy - 3, 3, '#1f5a9e', s === 2); blush(g, cx + rx * 0.35, cy + 2)
  smile(g, cx + rx - 4, cy + 1, 3)
  for (const [x, y, rr] of [[cx + rx + 3, cy - 6, 1.4], [cx + rx + 5, cy - 10, 1], [cx + rx + 2, cy - 13, 1.8]] as const) { orb(g, x, y, rr, rr, ramp('#cfe9ff'), 0, true); g.set(x - 0.5, y - 0.5, WHITE) }
}

const pebble: Draw = (g, s, { a, b, c }) => { // Stone: a pebble with legs -> a mossy boulder ox -> a horned monolith rhino
  const base = 41, cx = 24, rx = [9, 12, 14][s], ry = [7, 8.5, 10][s], cy = base - ry - 3
  for (const x of [cx - rx + 3, cx - 2, cx + 2, cx + rx - 4]) { g.rect(x, cy + ry - 2, x + 2, base, a.dark); g.line(x, base, x + 2, base, INK) }
  orb(g, cx, cy, rx, ry, a)
  if (s >= 1) {
    orb(g, cx - 2, cy - ry + 2, rx * 0.6, 2.2, ramp('#6fa84a'), 0) // moss on the back
    for (let i = 0; i < 4 + s * 2; i++) { const x = cx - rx * 0.55 + i * (rx * 1.1) / (3 + s * 2), y = cy - ry + 1; g.line(x, y, x + (i % 2 ? 1 : -1), y - 2, i % 2 ? '#8fcf5a' : '#4f8a3a') } // grass blades in the moss
    g.line(cx - rx + 2, cy + 2, cx + rx - 6, cy + 2, a.mid) // a seam in the stone
  }
  if (s === 2) {
    for (const [x, h] of [[cx - 8, 7], [cx - 4, 10]] as const) crystal(g, x, cy - ry + 2, h, 2.4, '#e8fbff', '#6fc8e6') // crystals growing on its back
    for (const [x, y] of [[cx - 6, cy + 4], [cx - 2, cy + 5], [cx + 2, cy + 4]]) { g.set(x, y, c.hi); g.set(x + 1, y, c.base) } // glowing runes
  }
  for (const [x, y] of [[cx - rx + 4, cy - 1], [cx - 2, cy + 3], [cx + 3, cy - 3]] as const) { g.line(x, y, x + 2, y + 1, a.dark) } // cracks
  const hx = cx + rx - 3, hy = cy - 1
  if (s === 2) { poly(g, [[hx + 3, hy - 3], [hx + 9, hy - 11], [hx + 5, hy - 2]], '#f0e6d0'); g.line(hx + 5, hy - 4, hx + 8, hy - 9, '#b8ab90') } // horn
  if (s >= 1) { orb(g, hx - 2, hy - ry + 2, 2, 3, b, -30, true); orb(g, hx + 3, hy - ry + 3, 2, 3, b, 30, true) } // ears/plates
  eye(g, hx - 4, hy - 2, 3, undefined, s === 2); eye(g, hx + 1, hy - 2, 3, undefined, s === 2)
  blush(g, hx - 6, hy + 3); blush(g, hx + 3, hy + 3); smile(g, hx - 2, hy + 3)
  void c
}

const zap: Draw = (g, s, { a, b, c }) => { // Spark: an electric mouse-fox -> a whiskered racer -> a thunder wolf with a bolt mane
  const base = 41, cx = 22, bw = [7, 9, 11][s], bh = [5, 6, 7][s], cy = base - bh - 4
  bolt(g, cx - bw - 4, cy + 2, 1.3 + s * 0.35, c.base, INK) // the tail is a bolt
  for (const x of [cx - bw + 2, cx - 1, cx + bw - 4]) g.rect(x, cy + bh - 2, x + 1, base, a.mid)
  orb(g, cx, cy, bw, bh, a)
  orb(g, cx + 1, cy + bh * 0.4, bw * 0.6, bh * 0.4, ramp('#fff6cc'), 0, true)
  if (s >= 1) for (let i = 0; i < 2 + s; i++) { const x = cx - bw + 3 + i * 4; g.line(x, cy - bh + 1, x + 1, cy - 1, c.base); g.line(x + 1, cy - 1, x, cy + 1, c.base) } // lightning stripes
  const hx = cx + bw - 1, hy = cy - bh - 1 + (s === 2 ? -1 : 0), hr = [5.5, 6, 6.5][s]
  if (s === 2) for (let i = 0; i < 5; i++) poly(g, [[hx - 5 + i * 2, hy + 3], [hx - 4 + i * 2, hy + 7], [hx - 3 + i * 2, hy + 3]], i % 2 ? c.base : a.dark) // a spiky collar
  // ears: tall with dark tips
  for (const d of [-1, 1]) { const ex = hx + d * 3; poly(g, [[ex - 2, hy - hr + 2], [ex + d * 1 - 0, hy - hr - 6 - s * 2], [ex + 2, hy - hr + 2]], a.base); poly(g, [[ex - 1, hy - hr - 2 - s * 2], [ex + d * 1, hy - hr - 6 - s * 2], [ex + 1, hy - hr - 2 - s * 2]], c.base) }
  if (s === 2) { for (let i = 0; i < 4; i++) bolt(g, cx - 6 + i * 3, cy - bh + 1, 0.9, c.base, INK) } // crackling mane
  orb(g, hx, hy, hr, hr * 0.9, a)
  if (s >= 1) { orb(g, hx + 3, hy + 3, 1.8, 1.4, ramp(c.base), 0, true); g.set(hx + 2, hy + 2, WHITE) } else { g.set(hx + 4, hy + 3, c.hi); g.set(hx + 5, hy + 4, c.base) } // a spark on the cheek (a glowing pouch when grown)
  if (s === 2) for (const [x, y] of [[4, 14], [44, 10], [41, 34]]) twinkle(g, x, y, WHITE, c.base) // sparks in the air
  eye(g, hx - 1, hy - 2, 3, undefined, s === 2); g.set(hx + hr, hy + 1, INK); smile(g, hx + 1, hy + 2, 3)
  if (s >= 1) { g.line(hx + 3, hy + 1, hx + 8, hy, INK); g.line(hx + 3, hy + 2, hx + 8, hy + 3, INK) } // whiskers
  void b
}

const flurry: Draw = (g, s, { a, b, c }) => { // Frost: a snowball sprite -> an ice fairy -> a crystal yeti
  const base = 41, cx = 24, r = [7.5, 8.5, 12][s], cy = base - r - (s === 1 ? 4 : 0)
  if (s === 1) { for (const d of [-1, 1]) { poly(g, [[cx + d * 4, cy - 2], [cx + d * 16, cy - 10], [cx + d * 13, cy + 1]], b.hi); g.line(cx + d * 5, cy - 2, cx + d * 14, cy - 8, b.base) } } // ice wings
  if (s === 2) { for (const d of [-1, 1]) { orb(g, cx + d * (r + 1), cy + 2, 3.5, 5.5, a, d * 20); crystal(g, cx + d * (r + 2), cy - 3, 6, 2, '#ffffff', b.base) } } // arms with ice shards
  if (s === 2) for (const d of [-1, 1]) { crystal(g, cx + d * (r - 2), cy - r * 0.55, 5, 3, '#ffffff', b.base) } // ice shoulder armour
  orb(g, cx, cy, r, r * 0.95, a)
  if (s >= 1) for (let i = 0; i < 9; i++) { const x = cx - r + 2 + i * (2 * r - 4) / 8, y = cy + r * 0.8 - Math.abs(i - 4) * 0.4; g.line(x, y, x, y + (i % 2 ? 2 : 3), b.base) } // a fringe of icicles
  const flake = (x: number, y: number, k: C) => { g.set(x, y, k); for (const [dx, dy] of [[1, 1], [-1, -1], [1, -1], [-1, 1], [2, 0], [-2, 0]]) g.set(x + dx, y + dy, k) }
  if (s === 1) { flake(cx - 5, cy + 5, b.base); flake(cx + 5, cy + 6, b.base) } // snowflake marks
  if (s === 2) { flake(cx, cy + 6, b.base); g.set(cx, cy + 4, b.base); g.set(cx, cy + 8, b.base); for (const [x, y] of [[cx + r + 3, cy + 2], [cx + r + 5, cy + 1]]) g.set(x, y, '#e8fbff') } // a snowflake on the chest, frosty breath
  // ice crown
  const n = [3, 3, 5][s]
  for (let i = 0; i < n; i++) { const x = cx - (n - 1) * 2.2 + i * 4.4, h = (i === Math.floor(n / 2) ? 7 : 5) + s; crystal(g, x, cy - r + 3, h, 2.2, '#ffffff', b.base) }
  const es = 3; eye(g, cx - 5, cy - 1, es, '#2f6fae'); eye(g, cx + 2, cy - 1, es, '#2f6fae')
  blush(g, cx - 7, cy + 4); blush(g, cx + 5, cy + 4)
  g.set(cx - 1, cy + 5, INK); g.set(cx, cy + 5, INK)
  if (s === 2) { for (const x of [cx - 4, cx, cx + 4]) { g.set(x, cy + 8, WHITE); g.set(x + 1, cy + 8, WHITE) } } // fangs of ice
  if (s >= 1) for (const [x, y] of [[cx - r - 4, cy - 8], [cx + r + 4, cy - 10], [cx + r + 2, cy + 6]] as const) { g.set(x, y, WHITE); g.set(x - 1, y, c.hi); g.set(x + 1, y, c.hi); g.set(x, y - 1, c.hi); g.set(x, y + 1, c.hi) }
}

const dune: Draw = (g, s, { a, b, c }) => { // Sand: a little sand snake -> a scythe-tailed viper -> a hooded mirage cobra with a gem
  const base = 41, n = [6, 8, 9][s], rr = [3, 3.5, 4][s]
  const pts: [number, number][] = []
  for (let i = 0; i < n; i++) pts.push([6 + i * (24 / n), base - rr - 1 - Math.max(0, Math.sin(i * 0.9) * 3)])
  if (s >= 1) { const [tx, ty] = pts[0]; poly(g, [[tx, ty], [tx - 4, ty - 8 - s * 2], [tx + 2, ty - 2]], c.base); g.line(tx - 3, ty - 7 - s * 2, tx, ty - 2, c.dark); for (let k = 1; k <= 2 + s; k++) g.set(tx + 0.5 - k * 0.6 + 1.2, ty - 2 - k * 2, c.hi) } // scythe tail with a serrated edge
  for (const [i, [x, y]] of pts.entries()) { orb(g, x, y, rr + 0.6, rr, a); if (i % 2) g.line(x - 1, y - 1, x + 1, y - 1, b.base) } // banded body
  if (s >= 1) for (const [i, [x, y]] of pts.entries()) if (i % 2 === 0) { g.set(x, y - rr + 1, b.dark); g.set(x - 1, y - rr + 2, b.dark); g.set(x + 1, y - rr + 2, b.dark); g.set(x, y - rr + 3, b.dark); g.set(x, y - rr + 2, c.hi) } // diamond pattern on the back
  const nx = 32, top = base - 14 - s * 3
  g.thick(pts[n - 1][0], pts[n - 1][1], nx, top + 5, a.base, 4) // raised neck
  if (s === 2) {
    orb(g, nx, top + 1, 10, 9, b, 0); orb(g, nx, top + 2, 7.5, 7, ramp(mix(b.base, '#fff2d0', 0.5)), 0, true) // a wide hood rising behind the head
    for (const d of [-1, 1]) { orb(g, nx + d * 7.5, top - 1, 1.8, 2.2, ramp(c.base), 0, true); g.set(nx + d * 7.5, top - 1, '#ffd84a') } // eye marks on the hood
    for (const y of [top + 9, top + 11]) g.line(nx - 3, y, nx + 2, y, '#f2c230') // gold neck bands
  }
  const hr = [4.5, 5, 5.5][s]
  orb(g, nx + 1, top, hr + 1, hr, a)
  if (s === 2) { orb(g, nx + 1, top - hr + 1, 1.6, 1.6, ramp('#3fc0e0'), 0); g.set(nx, top - hr, WHITE) } // gem
  eye(g, nx + 1, top - 2, 3, '#c07a10', s >= 1); g.line(nx + hr + 1, top + 2, nx + hr + 3, top + 3, '#e5484d'); g.set(nx + hr + 4, top + 2, '#e5484d') // tongue
  for (let i = 0; i < 3; i++) g.set(nx - 3 + i * 2, top + 2 + (i % 2), b.dark)
}

const cinder: Draw = (g, s, { a, b, c }) => { // Ember: a fire lizard with an ember tail -> a horned two-legged drake -> a winged fire dragon
  const base = 41, BONE = '#f4e6c0', belly = ramp(mix(a.base, '#ffe0b0', 0.6)), lava = '#ff8a1e'
  const fire = (x: number, y: number, h: number, w: number) => flame(g, x, y, h, w, [c.dark, lava, c.base, mix(c.base, '#ffffff', 0.7)])
  const crack = (x: number, y: number) => { g.line(x, y, x + 1, y + 2, lava); g.line(x + 1, y + 2, x, y + 4, lava); g.set(x + 1, y + 2, c.base) } // a glowing lava crack
  if (s === 0) { // a little fire lizard on all fours, its tail tip burning like an ember
    const cx = 21, cy = 34
    g.thick(cx - 6, cy + 1, cx - 12, cy - 1, a.mid, 3); g.thick(cx - 12, cy - 1, cx - 14, cy - 5, a.mid, 2) // the tail curls up
    fire(cx - 13, cy - 5, 8, 2.6)
    for (const x of [cx - 4, cx + 4]) { g.rect(x, cy + 2, x + 1, base, a.mid); g.set(x - 1, base, BONE); g.set(x + 2, base, BONE) } // stubby legs, little claws
    orb(g, cx, cy, 7, 5, a)
    orb(g, cx + 1, cy + 2, 4.5, 2.4, belly, 0, true)
    for (const x of [cx - 4, cx - 1, cx + 2]) g.set(x, cy - 5, b.base) // a ridge of dark nubs
    const hx = cx + 8, hy = cy - 7
    orb(g, hx, hy, 6, 5.5, a); orb(g, hx + 4, hy + 2, 3, 2.2, belly, 0, true) // a big round head and pale snout
    g.set(hx - 1, hy - 5, c.base); g.set(hx, hy - 5, lava) // an ember mark on the forehead
    eye(g, hx - 1, hy - 3, 3, '#b03a12'); blush(g, hx - 3, hy + 2); smile(g, hx + 3, hy + 2, 3); g.set(hx + 6, hy, INK)
    return
  }
  if (s === 1) { // a horned drake standing on two legs, dark plates down its back and lava cracks in its scales
    const cx = 21, cy = 28
    g.thick(cx - 4, cy + 7, cx - 12, cy + 10, a.mid, 4); g.thick(cx - 12, cy + 10, cx - 16, cy + 5, a.mid, 3) // tail
    fire(cx - 16, cy + 5, 11, 3.4)
    for (const x of [cx - 4, cx + 3]) { orb(g, x, cy + 8, 3.4, 3.6, a); g.rect(x - 1, cy + 10, x + 1, base, a.mid); for (const k of [-2, 0, 2]) g.set(x + k, base, BONE) } // thighs, legs and clawed feet
    for (let i = 0; i < 4; i++) poly(g, [[cx - 7, cy - 6 + i * 4], [cx - 11, cy - 5 + i * 4], [cx - 7, cy - 3 + i * 4]], b.base) // dark plates down the back
    orb(g, cx, cy, 7, 9, a)
    orb(g, cx + 2, cy + 2, 4, 6, belly, 0, true); for (let y = cy - 2; y <= cy + 6; y += 2) g.line(cx, y, cx + 4, y, belly.mid) // belly plates
    crack(cx - 4, cy - 4); crack(cx - 3, cy + 3)
    g.thick(cx + 4, cy - 3, cx + 9, cy + 1, a.mid, 2); g.set(cx + 10, cy + 1, BONE); g.set(cx + 10, cy + 2, BONE) // a clawed arm
    const hx = cx + 6, hy = cy - 12
    for (const d of [0, 3]) poly(g, [[hx - 4 + d, hy - 3], [hx - 10 + d, hy - 9], [hx - 2 + d, hy - 5]], b.base) // horns swept back
    orb(g, hx, hy, 6, 5.5, a); orb(g, hx + 5, hy + 2, 3.6, 2.6, a); orb(g, hx + 5, hy + 3, 2.6, 1.2, belly, 0, true) // head and long snout
    eye(g, hx - 1, hy - 3, 3, '#b03a12', true); g.set(hx + 8, hy + 1, INK); g.line(hx + 3, hy + 4, hx + 7, hy + 4, INK); g.set(hx + 6, hy + 4, WHITE) // a fang
    return
  }
  // the winged fire dragon: smoke-dark wings, a mane of flame, fire on its breath
  const cx = 20, cy = 27
  const wingAt = (sx: number, sy: number, tips: [number, number][], m: Ramp) => {
    for (let i = 0; i < tips.length - 1; i++) { const [ax, ay] = tips[i], [bx, by] = tips[i + 1], mx = sx + ((ax + bx) / 2 - sx) * 0.8, my = sy + ((ay + by) / 2 - sy) * 0.8; poly(g, [[sx, sy], [ax, ay], [mx, my], [bx, by]], i % 2 ? m.mid : m.base) }
    for (const [tx, ty] of tips) g.line(sx, sy, tx, ty, m.dark)
    g.line(sx, sy, tips[tips.length - 1][0], tips[tips.length - 1][1], BONE); g.set(tips[tips.length - 1][0], tips[tips.length - 1][1] - 1, BONE) // the arm and its claw
    for (let i = 0; i < tips.length - 1; i++) g.set(tips[i][0], tips[i][1], lava) // ember-lit wing tips
  }
  wingAt(cx + 2, cy - 6, [[cx + 12, cy - 9], [cx + 13, cy - 17], [cx + 9, cy - 24], [cx + 4, cy - 26]], ramp(b.dark)) // far wing, peeking over the shoulder
  wingAt(cx - 2, cy - 6, [[cx - 17, cy + 4], [cx - 19, cy - 6], [cx - 17, cy - 16], [cx - 10, cy - 24]], b) // near wing, spread wide
  g.thick(cx - 4, cy + 8, cx - 13, cy + 12, a.mid, 5); g.thick(cx - 13, cy + 12, cx - 18, cy + 8, a.mid, 3) // a heavy tail
  fire(cx - 18, cy + 7, 12, 3.8)
  for (const x of [cx - 4, cx + 4]) { orb(g, x, cy + 8, 4, 4.4, a); g.rect(x - 1, cy + 11, x + 1, base, a.mid); for (const k of [-2, 0, 2]) g.set(x + k, base, BONE) }
  orb(g, cx, cy, 8, 10, a)
  orb(g, cx + 2.5, cy + 2, 4.6, 7, belly, 0, true); for (let y = cy - 3; y <= cy + 7; y += 2) g.line(cx, y, cx + 5, y, belly.mid)
  crack(cx - 5, cy - 5); crack(cx - 4, cy + 2); crack(cx + 6, cy - 7)
  g.thick(cx + 5, cy - 3, cx + 10, cy + 2, a.mid, 3); for (const k of [0, 1, 2]) g.set(cx + 11 + (k === 1 ? 1 : 0), cy + 2 + k, BONE) // a clawed arm
  const hx = cx + 9, hy = cy - 15
  fire(hx - 6, hy + 7, 12, 4) // a mane of flame down the neck
  g.thick(cx + 2, cy - 8, hx - 2, hy + 3, a.base, 5) // neck
  for (const d of [0, 3]) poly(g, [[hx - 4 + d, hy - 3], [hx - 12 + d, hy - 9], [hx - 2 + d, hy - 5]], b.base) // long horns
  orb(g, hx, hy, 6, 5.2, a); orb(g, hx + 5, hy + 2, 4, 2.8, a); orb(g, hx + 5, hy + 3.5, 3, 1.2, belly, 0, true)
  eye(g, hx - 1, hy - 3, 3, '#ffd84a', true); g.set(hx + 8, hy + 1, INK)
  g.line(hx + 3, hy + 4, hx + 8, hy + 4, INK); g.set(hx + 4, hy + 4, WHITE); g.set(hx + 7, hy + 4, WHITE) // fangs
  for (const [i, col] of [c.dark, lava, c.base, '#fff6c8'].entries()) { const k = 1 - i * 0.22; poly(g, [[hx + 9, hy + 4], [hx + 9 + 8 * k, hy + 1 - 3 * k], [hx + 9 + 9 * k, hy + 5], [hx + 9 + 7 * k, hy + 6 + 2 * k]], col) } // fire on its breath
}

const magmite: Draw = (g, s, { a, b, c }) => { // Magma: a lava drop in a crust -> a shelled lava crab -> a walking volcano
  const base = 41, cx = 24, r = [7, 10, 12.5][s], cy = base - r * 0.8
  if (s >= 1) { for (const d of [-1, 1]) { orb(g, cx + d * (r + 3), cy - 2, 3.2, 2.6, b); poly(g, [[cx + d * (r + 3), cy - 4], [cx + d * (r + 6), cy - 7], [cx + d * (r + 4), cy - 2]], b.base) } } // claws
  for (let i = 0; i < (s ? 3 : 0); i++) for (const d of [-1, 1]) g.line(cx + d * (r - 2 - i * 3), cy + r * 0.5, cx + d * (r + 1 - i * 3), base, b.dark) // legs
  orb(g, cx, cy, r + 1, r * 0.8, ramp(c.base)) // molten body
  orb(g, cx, cy - r * 0.25, r, r * 0.55, b) // the crust shell on top
  if (s >= 1) { for (const k of [-0.45, 0, 0.45]) g.line(cx + k * r, cy - r * 0.75, cx + k * r * 1.3, cy - r * 0.05, b.dark); for (const k of [-0.6, -0.2, 0.2, 0.6]) poly(g, [[cx + k * r - 1, cy - r * 0.68], [cx + k * r, cy - r * 0.68 - 3], [cx + k * r + 1, cy - r * 0.68]], b.dark) } // shell plates and spikes
  if (s >= 1) for (const x of [cx - r * 0.6, cx + r * 0.5]) { g.line(x, cy + r * 0.25, x, cy + r * 0.25 + 2 + s, c.base); g.set(x, cy + r * 0.25 + 3 + s, '#ffd84a') } // lava drips
  if (s === 2) for (const d of [-1, 1]) { g.line(cx + d * 3, cy - r * 0.7, cx + d * 6, cy - r * 0.1, '#ff7a2a'); g.line(cx + d * 6, cy - r * 0.1, cx + d * 8, cy + 1, '#ffb03a') } // lava rivers down the sides
  for (let i = 0; i < 3 + s * 2; i++) { const x = cx - r + 3 + ((i * 5) % (2 * r - 4)), y = cy - r * 0.45 + (i % 3); g.line(x, y, x + 1, y + 2, '#ffb03a') } // glowing cracks
  if (s === 2) { poly(g, [[cx - 4, cy - r * 0.7], [cx - 2, cy - r - 5], [cx + 2, cy - r - 5], [cx + 4, cy - r * 0.7]], b.dark); flame(g, cx, cy - r - 5, 8, 3); for (const [x, y, rr] of [[cx - 7, cy - r - 9, 2.2], [cx + 7, cy - r - 11, 2.6], [cx + 10, cy - r - 6, 1.6]] as const) orb(g, x, y, rr, rr * 0.85, ramp('#9a90a0'), 0) } // the volcano erupts, puffing smoke
  eye(g, cx - 4, cy, 3, '#ffd84a', true); eye(g, cx + 2, cy, 3, '#ffd84a', true)
  g.line(cx - 2, cy + 5, cx + 2, cy + 5, INK)
  void a
}

const gloom: Draw = (g, s, { a, b, c }) => { // Shade: a sleepy night owlet -> a dusk bat-owl -> a moon raven with a crescent crown
  const base = 41, r = [7, 8.5, 10][s], cx = 24, cy = base - r - 2
  for (const x of [cx - 3, cx + 2]) { g.line(x, base - 2, x, base, c.base); g.line(x - 1, base, x + 1, base, c.base) }
  if (s >= 1) {
    for (const d of [-1, 1]) poly(g, [[cx + d * (r - 2), cy - 3], [cx + d * (r + 9 + s * 2), cy - 8 - s * 2], [cx + d * (r + 7), cy - 2], [cx + d * (r + 9 + s), cy + 3], [cx + d * (r + 4), cy + 1], [cx + d * (r + 2), cy + 6]], b.base) // bat wings
    for (const d of [-1, 1]) for (const [tx, ty] of [[r + 9 + s * 2, -8 - s * 2], [r + 9 + s, 3]]) g.line(cx + d * (r - 1), cy - 2, cx + d * tx, cy + ty, b.dark) // wing bones
    if (s === 2) for (const d of [-1, 1]) { const pts = [[r + 3, -4], [r + 6, -6], [r + 8, -3], [r + 5, 0]]; for (const [x, y] of pts) g.set(cx + d * x, cy + y, '#fff6c8'); g.set(cx + d * (r + 6), cy - 5, c.base) } // constellations on the wings
  }
  orb(g, cx, cy, r, r * 0.98, a)
  for (const d of [-1, 1]) poly(g, [[cx + d * (r - 5), cy - r + 2], [cx + d * (r - 1), cy - r - 4 - s], [cx + d * (r - 1), cy - r + 3]], a.base) // ear tufts
  orb(g, cx, cy + r * 0.45, r * 0.55, r * 0.42, ramp(mix(a.base, '#d8c8ff', 0.5)), 0, true)
  if (s >= 1) for (let i = 0; i < 2 + s; i++) for (let j = 0; j < 2; j++) { const x = cx - 3 + j * 4 + (i % 2) * 2, y = cy + r * 0.28 + i * 2; g.set(x, y, a.mid); g.set(x + 1, y + 1, a.mid) } // chest feather marks
  if (s === 2) for (const [x, y] of [[cx - r - 3, cy - r + 1], [cx + r + 3, cy - r], [cx - r - 6, cy + 7], [cx + r + 7, cy + 8]]) twinkle(g, x, y, '#fff6c8', c.base) // glowing rune dots
  for (const d of [-1, 1]) { orb(g, cx + d * 3.5, cy - 1, 3.2, 3.2, ramp(c.hi), 0, true); orb(g, cx + d * 3.5, cy - 1, 1.6, 1.8, ramp(INK), 0, true); g.set(cx + d * 3.5 - 1, cy - 2, WHITE) } // glowing moon eyes
  poly(g, [[cx - 1, cy + 2], [cx + 1, cy + 2], [cx, cy + 4]], c.base) // beak
  if (s === 2) { orb(g, cx, cy - r - 5, 4, 4, ramp(c.base), 0, true); orb(g, cx + 2, cy - r - 6, 3.5, 3.5, ramp('#120a20'), 0, true); g.set(cx - 2, cy - r - 4, WHITE) } // crescent moon crown
}

const wyrm: Draw = (g, s, { a, b, c }) => { // Drake: a dragon hatchling in its shell -> a winged wyvern -> a sky dragon trailing the aurora
  const base = 41
  if (s === 0) {
    const cx = 24, cy = 31
    orb(g, cx, cy - 1, 7, 7.5, a)
    orb(g, cx, cy + 1, 4.5, 4, ramp('#fff0c8'), 0, true)
    for (const d of [-1, 1]) { poly(g, [[cx + d * 3, cy - 7], [cx + d * 5, cy - 12], [cx + d * 5, cy - 6]], c.base) } // horn nubs
    eye(g, cx - 4, cy - 3, 3, '#3a5ad8'); eye(g, cx + 2, cy - 3, 3, '#3a5ad8'); blush(g, cx - 5, cy + 1); blush(g, cx + 4, cy + 1)
    poly(g, [[cx - 9, cy + 3], [cx + 9, cy + 3], [cx + 8, base], [cx - 8, base]], '#f3ead6') // egg shell
    for (let x = cx - 8, i = 0; x < cx + 8; x += 3, i++) poly(g, [[x, cy + 3], [x + 1.5, cy + (i % 2 ? 0 : 1)], [x + 3, cy + 3]], '#f3ead6')
    g.line(cx - 6, cy + 7, cx - 3, cy + 9, '#c8bc9e'); g.line(cx + 3, cy + 6, cx + 6, cy + 9, '#c8bc9e')
    return
  }
  // serpentine body
  const n = s === 1 ? 7 : 10, rr = s === 1 ? 3.2 : 3.6
  const pts: [number, number][] = []
  for (let i = 0; i < n; i++) pts.push([4 + i * (30 / n), base - 6 - Math.sin(i * 0.75 + 0.5) * 5])
  if (s === 2) for (let i = 0; i < n; i += 2) { const [x, y] = pts[i]; for (let k = 0; k < 4; k++) g.set(x - 1 + k, y - rr - 3 - k, ['#7fffd4', '#9f7fff', '#7fc8ff', '#ff9fe0'][k]) } // aurora trail
  const wx = pts[Math.floor(n / 2)][0], wy = pts[Math.floor(n / 2)][1] - 3
  poly(g, [[wx, wy], [wx - 6, wy - 14 - s * 2], [wx + 4, wy - 18 - s * 3], [wx + 10, wy - 12], [wx + 6, wy - 2]], b.base) // the wing
  for (const k of [0.35, 0.65]) g.line(wx, wy, wx - 6 + 16 * k, wy - 15 - s * 2, b.dark)
  g.line(wx, wy, wx - 6, wy - 14 - s * 2, b.hi); g.line(wx - 6, wy - 14 - s * 2, wx + 4, wy - 18 - s * 3, b.hi) // the wing's bony leading edge
  for (const [x, y] of [[wx + 4, wy - 18 - s * 3], [wx + 10, wy - 12]]) g.set(x, y - 1, '#f4e6c0') // wing claws
  for (const [i, [x, y]] of pts.entries()) { orb(g, x, y, rr + 0.8, rr, a); g.set(x, y + rr - 1, '#fff0c8'); g.set(x + 1, y + rr - 1, '#e8d8a8'); if (i % 2 === 0) poly(g, [[x - 1, y - rr], [x, y - rr - 2], [x + 1, y - rr]], c.base) } // belly plates, back spines
  for (const i of [1, n - 3]) { const [x, y] = pts[i]; g.line(x, y + rr, x - 1, y + rr + 2, a.dark); g.set(x - 2, y + rr + 2, '#f4e6c0'); g.set(x, y + rr + 2, '#f4e6c0') } // clawed feet
  const hx = 39, hy = base - 20 - s * 2
  g.thick(pts[n - 1][0], pts[n - 1][1], hx - 3, hy + 3, a.base, 5)
  if (s === 2) for (let i = 0; i < 4; i++) { const y = hy - 3 + i * 2.5; poly(g, [[hx - 3, y], [hx - 9 - i, y + 1 + i * 0.8], [hx - 12 - i, y + 4 + i], [hx - 3, y + 2]], i % 2 ? '#f4e6c0' : '#fffaf0') } // a flowing cream mane
  orb(g, hx, hy, 6, 5, a); orb(g, hx + 4, hy + 2, 3, 2.4, a)
  for (const d of [0, 3]) poly(g, [[hx - 3 + d, hy - 3], [hx - 6 + d, hy - 9 - s * 2], [hx - 1 + d, hy - 4]], c.base) // horns
  eye(g, hx, hy - 2, 3, '#d8a020', true); g.set(hx + 6, hy + 1, INK)
  if (s === 2) { g.line(hx + 6, hy + 3, hx + 10, hy + 6, c.base); g.line(hx + 6, hy + 4, hx + 9, hy + 8, c.base); g.line(hx + 10, hy + 6, hx + 12, hy + 5, c.base); g.line(hx + 9, hy + 8, hx + 10, hy + 11, c.base) } // long whiskers
  if (s === 2) { const [px, py] = pts[n - 2]; orb(g, px + 2, py + 6, 2.2, 2.2, ramp('#cfe9ff'), 0); g.set(px + 1, py + 5, WHITE) } // a star-pearl held in a claw
}

// ---- four new families (preview) -------------------------------------------------------------------------------

const moss: Draw = (g, s, { a, b, c }) => { // Leaf: a moss pup with a seed pod on its back -> ferns burst from the pod -> a gentle giant with a crystal garden on its back
  const base = 41, bw = [8, 10.5, 13][s], bh = [5.5, 6.5, 8][s], cx = [20, 20, 19][s], cy = base - bh - 3, BARK = ramp('#9a6a3a')
  const legs = (xs: number[], far: boolean) => { for (const x of xs) { g.rect(x, cy + 1, x + 1 + s, base, far ? a.dark : a.mid); for (let k = 0; k <= 1 + s; k += 1 + (s > 0 ? 1 : 0)) g.set(x + k, base, s === 2 ? BARK.dark : b.dark) } }
  legs([cx - bw + 3, cx + bw - 5], true)
  orb(g, cx, cy, bw, bh, a)
  orb(g, cx + 1, cy + bh * 0.45, bw * 0.65, bh * 0.38, ramp(mix(a.base, '#f4ffe0', 0.55)), 0, true) // pale belly
  for (const [x, y] of [[cx - 4, cy - 1], [cx + 1, cy - 2], [cx - 1, cy + 1], [cx + 4, cy]]) g.set(x, y, a.mid) // mossy flecks
  legs([cx - bw + 5, cx + bw - 3], false)
  if (s === 0) { orb(g, cx - 2, cy - bh + 1, 4.2, 3.4, BARK); g.line(cx - 2, cy - bh - 2, cx - 2, cy - bh - 4, b.dark); leaf(g, cx - 2, cy - bh - 4, 4, -40, b) } // the seed pod and a sprout
  if (s === 1) {
    orb(g, cx - 2, cy - bh + 1, 4.6, 2.4, BARK) // the pod, split open
    for (const [d, l] of [[-150, 11], [-120, 12], [-90, 11], [-60, 10], [-30, 8]] as const) leaf(g, cx - 2, cy - bh, l, d, b) // ferns burst out
    orb(g, cx - 2, cy - bh - 2, 1.6, 1.6, ramp(c.base), 0, true); g.set(cx - 2, cy - bh - 2, '#fff2c0') // a first bud
  }
  const y0 = cy - bh + 3, skirt = () => orb(g, cx - 4, y0, 12, 2, b) // a moss skirt where the scenery meets its back
  if (s === 2) { // a crystal garden: green gems growing out of a mossy rock
    orb(g, cx - 4, y0 - 1, 10, 4, ramp('#8e92a6'))
    for (const [x, y, h, w] of [[cx - 12, y0 - 2, 7, 2], [cx + 2, y0 - 2, 7, 2], [cx - 9, y0 - 3, 10, 2.6], [cx - 3, y0 - 4, 14, 3.2], [cx - 1, y0 - 1, 6, 2]] as const) crystal(g, x, y, h, w, '#d8ffe8', '#3fb88a')
    skirt(); twinkle(g, cx - 6, y0 - 16, '#ffffff', '#bff8d8'); twinkle(g, cx + 5, y0 - 10, '#ffffff', '#bff8d8')
  }
  const hx = cx + bw - 1, hy = cy - bh + 1 - s, hr = [6, 6.5, 7][s]
  if (s === 2) for (const d of [-1, 1]) { const x0 = hx + d * 3; g.line(x0, hy - hr + 1, x0 + d * 3, hy - hr - 5, BARK.base); g.line(x0 + d * 2, hy - hr - 3, x0 + d * 5, hy - hr - 5, BARK.base); leaf(g, x0 + d * 3, hy - hr - 5, 4, d < 0 ? -130 : -50, b) } // branch antlers with leaves
  else for (const d of [-1, 1]) leaf(g, hx + d * 3, hy - hr + 2, 5 + s, d < 0 ? -125 : -55, b) // leaf ears
  orb(g, hx, hy, hr, hr * 0.92, a)
  orb(g, hx + hr * 0.55, hy + 2, 3, 2.2, ramp(mix(a.base, '#f4ffe0', 0.55)), 0, true) // muzzle
  g.set(hx + hr * 0.55 + 2, hy + 1, INK)
  if (s >= 1) for (let i = 0; i < 4; i++) leaf(g, hx - hr + 1, hy + 1 + i * 1.5, 3 + s, 160 + i * 12, ramp(b.dark)) // a ruff of moss at the neck
  eye(g, hx - 2, hy - 2, 3, '#2f7a3a'); blush(g, hx - 3, hy + 2); smile(g, hx + 1, hy + 3, 3)
}

const kelp: Draw = (g, s, { a, b, c }) => { // Tide: a tiny seahorse -> a kelp-crested knight in gold plates -> a great sea steed with a flowing kelp mane
  const k = [0.8, 1, 1.18][s], cx = 24, top = [14, 10, 6][s]
  const seg: [number, number, number][] = [[cx, top + 9 * k, 4.4], [cx - 1, top + 15 * k, 4.6], [cx, top + 21 * k, 4.2], [cx + 2, top + 26 * k, 3.2], [cx + 5, top + 28.5 * k, 2.4], [cx + 6.5, top + 26 * k, 1.8]]
  if (s >= 1) { poly(g, [[cx - 4, top + 12 * k], [cx - 10 - s * 2, top + 13 * k], [cx - 11 - s * 2, top + 18 * k], [cx - 4, top + 20 * k]], b.base); for (let i = 0; i < 3; i++) g.line(cx - 4, top + (14 + i * 2.5) * k, cx - 10 - s * 2, top + (14 + i * 2) * k, b.dark) } // a dorsal fin
  if (s === 2) for (let i = 0; i < 5; i++) { const y = top + 3 + i * 3; poly(g, [[cx - 3, y], [cx - 9 - i, y + 3], [cx - 12 - (i % 2) * 2, y + 7], [cx - 3, y + 3]], i % 2 ? b.base : b.hi) } // a flowing kelp mane
  for (const [x, y, r] of seg) orb(g, x, y, r * k, r * k * 0.95, a)
  for (let i = 0; i < 5; i++) g.line(cx + 2 * k, top + (10 + i * 3) * k, cx + 4 * k, top + (10 + i * 3) * k, a.hi) // belly ridges
  if (s >= 1) for (const y of [top + 11 * k, top + 15 * k]) { orb(g, cx + 2.5, y, 2.4, 1.4, ramp(c.base), 0, true); g.set(cx + 2, y - 1, mix(c.base, '#ffffff', 0.6)) } // gold chest plates
  const hx = cx + 2, hy = top + 2
  g.thick(hx + 3, hy + 1, hx + 9 * k, hy + 3, a.base, 3); g.set(hx + 9 * k + 1, hy + 3, a.dark) // the long snout
  orb(g, hx, hy, 5 * k, 4.6 * k, a)
  if (s === 0) { leaf(g, hx - 2, hy - 4, 4, -120, b); leaf(g, hx, hy - 4, 3, -80, b) } // a little kelp tuft
  if (s >= 1) { for (const [d, l] of [[-150, 7], [-120, 8], [-95, 6]] as const) leaf(g, hx - 1, hy - 3, l + s, d, b) } // a kelp crest
  if (s === 2) { poly(g, [[hx + 1, hy - 4], [hx + 5, hy - 14], [hx + 3, hy - 4]], c.base); g.line(hx + 2, hy - 6, hx + 4, hy - 12, mix(c.base, '#ffffff', 0.5)); orb(g, hx - 1, hy - 1, 3.6, 1.2, ramp(c.base), -10, true) } // a spiral horn and a gold helm band
  eye(g, hx - 1, hy - 2, 3, '#1f5a9e', s === 2); blush(g, hx - 1, hy + 2)
  for (const [x, y, r] of [[40, top + 2, 1.6], [42, top - 3 > 2 ? top - 3 : 3, 1.1], [38, top + 8, 1]] as const) { orb(g, x, y, r, r, ramp('#cfe9ff'), 0, true); g.set(x - 0.5, y - 0.5, WHITE) } // bubbles
}

const mammoth: Draw = (g, s, { a, b, c }) => { // Frost: a woolly calf -> a shaggy tusked mammoth with ice spikes -> a giant with a glacier on its back and tusks of ice
  const base = 41, bw = [8.5, 11.5, 14][s], bh = [6.5, 8, 9.5][s], cx = [20, 19, 18][s], cy = base - bh - [3, 4, 5][s]
  const fur = ramp(mix(a.base, '#ffffff', 0.35)), IVORY = ramp(c.base)
  const legs = (xs: number[], col: string) => { for (const x of xs) { g.rect(x, cy + bh - 3, x + 2 + s, base, col); g.line(x, base, x + 2 + s, base, fur.hi) } }
  legs([cx - bw + 3, cx + bw - 5 - s], a.dark)
  if (s >= 1) for (const [x, h] of (s === 1 ? [[cx - 6, 5], [cx - 2, 6], [cx + 2, 5]] : [[cx - 10, 7], [cx - 6, 10], [cx - 2, 12], [cx + 2, 9], [cx + 6, 7]]) as [number, number][]) crystal(g, x, cy - bh + 3, h, 2.4, '#ffffff', b.base) // ice spikes, then a glacier ridge
  orb(g, cx, cy, bw, bh, a)
  for (let i = 0; i <= bw * 2 - 2; i += 2) { const x = cx - bw + 1 + i; poly(g, [[x - 1, cy + bh - 2], [x, cy + bh + 1 + (i % 4 ? 0 : 1)], [x + 1, cy + bh - 2]], a.mid) } // a shaggy fringe
  for (const [x, y] of [[cx - 4, cy - 2], [cx + 1, cy - 3], [cx - 1, cy + 1], [cx + 5, cy - 1], [cx - 7, cy + 1]]) { g.set(x, y, fur.hi); g.set(x + 1, y + 1, a.mid) } // woolly tufts
  legs([cx - bw + 6, cx + bw - 3 - s], a.mid)
  const hx = cx + bw - 1, hy = cy - bh * 0.35, hr = [6, 7, 8][s]
  orb(g, hx - hr * 0.6, hy + 1, hr * 0.55, hr * 0.8, ramp(a.mid), 0) // a floppy ear
  orb(g, hx, hy, hr, hr * 0.92, a)
  for (let i = 0; i < 5 + s; i++) { const x = hx - hr + 2 + i * (hr * 1.4) / (4 + s); poly(g, [[x - 1.5, hy - hr + 3], [x - 0.5, hy - hr - 1 - (i % 2)], [x + 1.5, hy - hr + 3]], i % 2 ? fur.base : fur.hi) } // a shaggy woolly hump on the head
  // the trunk curls down and forward
  const t = [[hx + hr - 2, hy + 1], [hx + hr, hy + 4 + s], [hx + hr, hy + 7 + s * 2], [hx + hr + 2, hy + 9 + s * 2]] as const
  for (let i = 0; i < t.length - 1; i++) g.thick(t[i][0], t[i][1], t[i + 1][0], t[i + 1][1], i === t.length - 2 ? a.mid : a.base, 3 - (i > 1 ? 1 : 0))
  // tusks: nubs, then curved ivory, then great curved blades of ice
  const tusk = s === 2 ? ramp('#e8fbff') : IVORY, tl = [2, 6, 9][s], pts: [number, number][] = []
  for (let i = 0; i <= 6; i++) { const k = i / 6; pts.push([hx + hr - 3 + k * tl, hy + 3 + Math.sin(k * Math.PI * 0.75) * (1 + s * 1.5) - k * k * s * 4]) } // forward, down, then sweeping up
  for (let i = 0; i < pts.length - 1; i++) g.thick(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], i < 4 ? tusk.base : tusk.hi, s === 0 ? 1 : i < 4 ? 2 : 1)
  if (s > 0) for (let i = 1; i < 5; i++) g.set(pts[i][0], pts[i][1] + 1, tusk.mid) // shade under the tusk
  if (s === 0) for (const [x, y] of [[hx - 1, hy - hr + 1]]) { g.set(x, y, '#ffffff'); for (const [dx, dy] of [[1, 1], [-1, -1], [1, -1], [-1, 1]]) g.set(x + dx, y + dy, b.base) } // a snowflake on the brow
  else for (let i = 0; i < 4; i++) g.set(hx - 3 + i * 1.5, hy - hr + 1 - (i % 2), fur.hi) // a woolly crown
  eye(g, hx - 1, hy - 2, 3, '#4a7ab8', s === 2); blush(g, hx - 3, hy + 2)
}

const inkcat: Draw = (g, s, { a, b, c }) => { // Shade: an ink-dripping kitten -> a sleek glowing-striped stalker -> a great shadow panther with twin smoke tails
  const base = 41, glow = ramp(c.base)
  const tail = (x0: number, y0: number, len: number, curl: number) => { let x = x0, y = y0; for (let i = 0; i < len; i++) { const nx = x - 1.2, ny = y - 1 + Math.sin(i * 0.5 + curl) * 0.9; g.thick(x, y, nx, ny, a.base, 2); x = nx; y = ny } return [x, y] as const }
  if (s === 0) { // a kitten sitting up
    const cx = 22, cy = 33
    const [tx, ty] = tail(cx - 5, cy + 4, 8, 0); orb(g, tx, ty, 2, 2.2, ramp(INK)); g.set(tx, ty + 2, INK); g.set(tx, ty + 3, a.dark) // the tail ends in a drop of ink
    orb(g, cx, cy, 7, 6.5, a); orb(g, cx + 1, cy + 3, 3.5, 2.8, b, 0, true)
    for (const x of [cx - 3, cx + 2]) orb(g, x + 1, base - 1, 2.4, 1.6, a)
    const hx = cx + 2, hy = cy - 9
    for (const d of [-1, 1]) { poly(g, [[hx + d * 2, hy - 4], [hx + d * 5.5, hy - 11], [hx + d * 6.5, hy - 2]], a.base); poly(g, [[hx + d * 3.5, hy - 4], [hx + d * 5.2, hy - 8.5], [hx + d * 5.5, hy - 4]], b.base) } // pointed ears
    orb(g, hx, hy, 7, 6, a)
    poly(g, [[hx, hy - 6], [hx + 1, hy - 4], [hx + 2, hy - 6], [hx + 1, hy - 5.2]], glow.base) // a star on the forehead
    eye(g, hx - 4, hy - 1, 3, c.base); eye(g, hx + 1, hy - 1, 3, c.base); g.set(hx - 1, hy + 3, '#ff8fa3'); smile(g, hx - 2, hy + 4, 3)
    for (const d of [-1, 1]) g.line(hx + d * 5, hy + 2, hx + d * 9, hy + 1, b.hi) // whiskers
    return
  }
  const bw = s === 1 ? 10 : 12.5, bh = s === 1 ? 5 : 6.5, cx = s === 1 ? 22 : 21, cy = base - bh - 6
  if (s === 1) { const [tx, ty] = tail(cx - bw + 1, cy - 1, 9, 1); for (let i = 0; i < 3; i++) g.set(tx - 1 + i, ty - 1 - (i % 2), i % 2 ? b.hi : glow.base) } // a tail ending in glowing wisps
  else for (const off of [0, 2.2]) { const [tx, ty] = tail(cx - bw + 1, cy - 2 + off * 2, 10, off); orb(g, tx, ty, 2.6, 2.2, ramp(b.base), 0); g.set(tx, ty - 1, glow.hi) } // twin tails of smoke
  for (const x of [cx - bw + 3, cx + bw - 5]) { g.rect(x, cy + 2, x + 1 + (s - 1), base, a.dark); g.set(x + 2 + (s - 1), base, glow.base) } // far legs, claws aglow
  orb(g, cx, cy, bw, bh, a)
  for (let i = 0; i < (s === 1 ? 3 : 4); i++) { const x = cx - bw + 4 + i * 4; g.line(x, cy - bh + 1, x + 1, cy - 1, glow.base); g.set(x + 1, cy, glow.dark) } // glowing stripes
  for (const x of [cx - bw + 5, cx + bw - 3]) { g.rect(x, cy + 2, x + 1 + (s - 1), base, a.mid); g.set(x + 2 + (s - 1), base, glow.base) }
  const hx = cx + bw, hy = cy - bh - 1, hr = s === 1 ? 5.5 : 6.5
  if (s === 2) for (let i = 0; i < 5; i++) poly(g, [[hx - 5, hy - 3 + i * 2.5], [hx - 11 - (i % 2) * 2, hy - 2 + i * 3], [hx - 4, hy + i * 2.5]], i % 2 ? a.dark : b.base) // a spiky shadow mane
  for (const d of [-1, 1]) { poly(g, [[hx + d * 2 - 1, hy - hr + 2], [hx + d * 4, hy - hr - 6], [hx + d * 5, hy - hr + 3]], a.base); g.set(hx + d * 4, hy - hr - 2, b.base) }
  orb(g, hx, hy, hr, hr * 0.85, a)
  orb(g, hx + hr * 0.6, hy + 2, 2.6, 1.8, b, 0, true); g.set(hx + hr * 0.6 + 2, hy + 1, '#ff8fa3')
  if (s === 2) { orb(g, hx - 1, hy - hr + 1, 1.8, 1.8, glow, 0, true); orb(g, hx, hy - hr + 0.5, 1.6, 1.6, ramp(a.base), 0, true) } // a crescent on the brow
  eye(g, hx - 2, hy - 2, 3, c.base, true); g.line(hx + 1, hy + 3, hx + 4, hy + 3, INK); if (s === 2) { g.set(hx + 2, hy + 4, WHITE); g.set(hx + 4, hy + 4, WHITE) }
  for (const k of [-1, 1]) g.line(hx + 3, hy + 2 + k, hx + 8, hy + 1 + k * 2, b.hi) // whiskers
  if (s === 2) for (const [x, y] of [[6, 10], [12, 5], [41, 9]]) twinkle(g, x, y, glow.hi, glow.base) // drifting sparks of shadow-light
}

// ---- palettes ---------------------------------------------------------------------------------------------------
const P = (a: C, b: C, c: C): FamCols => ({ a: ramp(a), b: ramp(b), c: ramp(c) })
const FAMS: Record<string, { draw: Draw; normal: FamCols; shiny: FamCols }> = {
  moss: { draw: moss, normal: P('#7cc98a', '#3f9a4a', '#f29ac0'), shiny: P('#d8c86a', '#b0702a', '#ff7a5a') },
  kelp: { draw: kelp, normal: P('#3fb8b0', '#2f8a5a', '#f2c230'), shiny: P('#f29ac0', '#7a4ab0', '#c8f0ff') },
  mammoth: { draw: mammoth, normal: P('#b9cbe4', '#8fcbe6', '#f4e6c0'), shiny: P('#c89a6a', '#e0a050', '#fff6d8') },
  inkcat: { draw: inkcat, normal: P('#3a3456', '#6a5aa0', '#5ae0ff'), shiny: P('#f0eef8', '#b0a8d0', '#ff5a9a') },
  sprout: { draw: sprout, normal: P('#7ccf5a', '#3f9e3a', '#b97a3a'), shiny: P('#f0c44a', '#d47a2a', '#b97a3a') },
  moth: { draw: moth, normal: P('#f3e7c4', '#b9d86a', '#f2c230'), shiny: P('#f8d8ec', '#e07ac0', '#7fd8ff') },
  chirp: { draw: chirp, normal: P('#6fb4f2', '#3f7fd0', '#f2c230'), shiny: P('#f6a8c8', '#d05a8a', '#ffe070') },
  puddle: { draw: puddle, normal: P('#4aa3ef', '#2f6fbf', '#f2c230'), shiny: P('#b48cf2', '#7a4ad0', '#ffe070') },
  pebble: { draw: pebble, normal: P('#a89478', '#7a6a50', '#6fa84a'), shiny: P('#8fb0d0', '#5a7a98', '#e0f0ff') },
  zap: { draw: zap, normal: P('#3fc8c0', '#1f7a90', '#ffe14a'), shiny: P('#b07af2', '#5a2aa0', '#9fe8ff') },
  flurry: { draw: flurry, normal: P('#dff4ff', '#7fcbe6', '#ffffff'), shiny: P('#ffe4f4', '#e8a0d0', '#ffffff') },
  dune: { draw: dune, normal: P('#e3b86a', '#a8743a', '#7a4a20'), shiny: P('#9fd49a', '#4a8a4a', '#2a5a2a') },
  cinder: { draw: cinder, normal: P('#d8452a', '#3a2a33', '#ffd84a'), shiny: P('#3a7ad8', '#1f2a44', '#9fe8ff') }, // crimson scales, smoke-dark wings; shiny breathes blue fire
  magmite: { draw: magmite, normal: P('#c0392b', '#5a4a4a', '#ff7a2a'), shiny: P('#3a6a9a', '#2a2a3a', '#5ae0ff') },
  gloom: { draw: gloom, normal: P('#5a4590', '#3a2a66', '#f2c230'), shiny: P('#e8e4f4', '#a8a0c8', '#ff7ab0') },
  wyrm: { draw: wyrm, normal: P('#4a72de', '#7f9cff', '#f2c230'), shiny: P('#d8dce8', '#a8b4d0', '#ff8ad0') },
}

const cache = new Map<string, { w: number; h: number; rects: PixelRect[] }>()
export function critterPixels(familyId: string, stage: number, shiny = false) {
  const key = `${familyId}:${stage}:${shiny}`
  const hit = cache.get(key); if (hit) return hit
  const f = FAMS[familyId], g = new G(CW, CH)
  if (f) { f.draw(g, Math.max(0, Math.min(2, stage)), shiny ? f.shiny : f.normal); g.outline(OUT) }
  if (shiny && f) for (const [x, y] of [[3, 6], [43, 4], [41, 30]] as const) { g.set(x, y, '#fff6a0'); g.set(x - 1, y, '#ffe070'); g.set(x + 1, y, '#ffe070'); g.set(x, y - 1, '#ffe070'); g.set(x, y + 1, '#ffe070') } // shiny sparkles
  const out = { w: CW, h: CH, rects: toRects(g) }
  cache.set(key, out); return out
}
