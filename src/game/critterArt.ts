// Critter pixel art, drawn in code. Every family has its own hand-built design (not a shared template), drawn with a
// small toolkit: shaded ellipses lit from the top left, big shiny eyes, leaves, flames, crystals, wings and bolts.
// Each evolution is bigger and more dramatic, and a shiny swaps to its own palette. Pure: family + stage + shiny in,
// rectangles out (so it is cheap to cache and identical on every device).
import { toRects, type PixelRect } from './pixelHero'
import { G, INK, WHITE, blush, polish, type Texture, bolt, crystal, eye, flame, leaf, mix, orb, poly, ramp, smile, wing, type C, type Ramp } from './pixelKit'

export const CW = 48, CH = 44 // logical canvas; drawn at RES× resolution for smooth curves and fine detail
export const RES = 2
type Draw = (g: G, stage: number, c: FamCols) => void
interface FamCols { a: Ramp; b: Ramp; c: Ramp } // main, secondary, accent

// ---- the twelve families ---------------------------------------------------------------------------------------

const sprout: Draw = (g, s, { a, b, c }) => { // Leaf: a bulb with a sprout -> a leafy imp -> a walking bramble king
  const base = 41, r = [7.5, 9.5, 12][s], cx = 24, cy = base - r
  if (s >= 1) { orb(g, cx - r + 1, base - 1, 3, 2, a); orb(g, cx + r - 2, base - 1, 3, 2, a) } // feet
  if (s === 2) { for (const [x, y, d] of [[cx - r - 2, cy - 2, 200], [cx + r + 1, cy - 3, -20]] as const) leaf(g, x, y, 8, d, b) } // leafy arms
  orb(g, cx, cy, r + 0.5, r, a)
  orb(g, cx, cy + r * 0.45, r * 0.62, r * 0.42, ramp(mix(a.base, '#fff6d0', 0.55)), 0, true) // pale belly
  if (s === 0) { g.line(cx, cy - r, cx, cy - r - 3, b.dark); leaf(g, cx, cy - r - 3, 6, -35, b); leaf(g, cx, cy - r - 2, 4, 210, b) }
  if (s === 1) { for (const [d, l] of [[-70, 8], [-30, 7], [-115, 7], [-150, 6]] as const) leaf(g, cx, cy - r + 1, l, d, b) }
  if (s === 2) {
    for (const [d, l] of [[-90, 10], [-55, 9], [-125, 9], [-20, 8], [-160, 8]] as const) leaf(g, cx, cy - r + 2, l, d, b)
    for (const [x, y] of [[cx - 6, cy - r - 5], [cx + 7, cy - r - 4], [cx, cy - r - 8]]) { orb(g, x, y, 2, 2, ramp('#ff6f91')); g.set(x, y, '#ffe27a') } // flowers
    for (const x of [cx - r + 2, cx + r - 3]) g.set(x, cy + 2, c.base) // thorns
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
  if (s >= 1) { spot(cx - wr, cy - 4, s === 2 ? 3 : 2.2); spot(cx + wr, cy - 4, s === 2 ? 3 : 2.2) }
  if (s === 2) { for (const x of [cx - 14, cx + 14]) g.set(x, cy - 9, '#fff6a0') }
  orb(g, cx, cy + 3, 3.4 + s * 0.6, 6 + s, a) // body
  for (let i = 0; i < 3 + s; i++) g.line(cx - 3, cy + 1 + i * 2, cx + 3, cy + 1 + i * 2, a.mid)
  orb(g, cx, cy - 4, 5 + s * 0.6, 4.6 + s * 0.4, ramp(mix(a.base, '#ffffff', 0.4))) // fluffy head
  for (const d of [-1, 1]) { g.line(cx + d * 2, cy - 8, cx + d * (5 + s), cy - 13 - s * 2, INK); orb(g, cx + d * (5 + s), cy - 13 - s * 2, 1.5, 1.5, c, 0, true) }
  eye(g, cx - 4, cy - 5, 3, '#4a2a7a'); eye(g, cx + 2, cy - 5, 3, '#4a2a7a'); blush(g, cx - 5, cy - 1); blush(g, cx + 4, cy - 1)
  for (let i = 0; i < 3; i++) g.line(cx - 3 + i * 3, cy + 9 + s, cx - 4 + i * 3, cy + 12 + s, INK) // little legs
}

const chirp: Draw = (g, s, { a, b, c }) => { // Sky: a round chick -> a crested hawk -> a storm eagle, wings spread
  const base = 41, r = [7, 8.5, 9.5][s], cx = 22, cy = base - r - 2
  for (const x of [cx - 3, cx + 2]) { g.line(x, base - 3, x, base, '#e8a030'); g.line(x - 1, base, x + 1, base, '#e8a030') }
  if (s === 2) { wing(g, cx - 4, cy - 2, 16, 5, -1, b, 40); wing(g, cx + 5, cy - 3, 15, 5, 1, b, 40) }
  orb(g, cx - r + 1, cy + 3, 4, 2, b, -25) // tail
  if (s >= 1) { orb(g, cx - r - 1, cy + 5, 5, 1.6, b, -15); orb(g, cx - r, cy + 1, 4, 1.4, ramp(c.base), -35) }
  orb(g, cx, cy, r, r * 0.95, a)
  orb(g, cx + 1, cy + r * 0.4, r * 0.6, r * 0.45, ramp('#fff4dc'), 0, true) // belly
  if (s < 2) orb(g, cx - 2, cy + 2, r * 0.55, r * 0.35, b, 25) // folded wing
  // crest
  if (s === 0) { g.line(cx + 1, cy - r, cx - 1, cy - r - 3, b.dark); g.line(cx + 2, cy - r, cx + 2, cy - r - 2, b.dark) }
  else for (let i = 0; i < 2 + s; i++) orb(g, cx - 1 - i * 2, cy - r - 2 - i, 4 + s, 1.1, i ? b : ramp(c.base), -150 + i * 12, true)
  // beak and face
  poly(g, [[cx + r - 1, cy - 2], [cx + r + 3 + s, cy], [cx + r - 1, cy + 1]], '#f2a030'); g.set(cx + r, cy, '#b86a10')
  eye(g, cx + 2, cy - 3, s === 0 ? 3 : 3, undefined, s === 2); blush(g, cx + 1, cy + 2)
}

const puddle: Draw = (g, s, { a, b, c }) => { // Tide: a bubbly tadpole fish -> a frilled ripple fish -> a crowned sea king
  const cx = 26, cy = [30, 29, 27][s], rx = [8, 10, 12][s], ry = [6.5, 7.5, 9][s]
  const tail = (k: number) => { poly(g, [[cx - rx + 1, cy], [cx - rx - 6 - k, cy - 5 - k], [cx - rx - 4 - k, cy], [cx - rx - 6 - k, cy + 5 + k]], b.base); g.line(cx - rx - 5 - k, cy - 4 - k, cx - rx - 3 - k, cy, b.dark) }
  tail(s * 2)
  if (s >= 1) { poly(g, [[cx - 3, cy - ry + 1], [cx + 1, cy - ry - 4 - s * 2], [cx + 5, cy - ry + 1]], b.base); poly(g, [[cx - 1, cy + ry - 1], [cx + 2, cy + ry + 3], [cx + 5, cy + ry - 1]], b.base) }
  orb(g, cx, cy, rx, ry, a)
  orb(g, cx + 2, cy + ry * 0.45, rx * 0.65, ry * 0.4, ramp('#e6f6ff'), 0, true)
  for (let i = 0; i < 2 + s; i++) g.set(cx - 4 + i * 3, cy - 1 + (i % 2), a.hi) // shine dots
  if (s === 2) { for (let i = 0; i < 3; i++) poly(g, [[cx - 2 + i * 3, cy - ry + 1], [cx - 1 + i * 3, cy - ry - 4 - (i === 1 ? 2 : 0)], [cx + i * 3, cy - ry + 1]], c.base) } // crown
  eye(g, cx + rx * 0.35, cy - 3, 3, '#1f5a9e', s === 2); blush(g, cx + rx * 0.35, cy + 2)
  smile(g, cx + rx - 4, cy + 1, 3)
  for (const [x, y, rr] of [[cx + rx + 3, cy - 6, 1.4], [cx + rx + 5, cy - 10, 1], [cx + rx + 2, cy - 13, 1.8]] as const) { orb(g, x, y, rr, rr, ramp('#cfe9ff'), 0, true); g.set(x - 0.5, y - 0.5, WHITE) }
}

const pebble: Draw = (g, s, { a, b, c }) => { // Stone: a pebble with legs -> a mossy boulder ox -> a horned monolith rhino
  const base = 41, cx = 24, rx = [9, 12, 14][s], ry = [7, 8.5, 10][s], cy = base - ry - 3
  for (const x of [cx - rx + 3, cx - 2, cx + 2, cx + rx - 4]) { g.rect(x, cy + ry - 2, x + 2, base, a.dark); g.line(x, base, x + 2, base, INK) }
  orb(g, cx, cy, rx, ry, a)
  if (s >= 1) { orb(g, cx - 2, cy - ry + 2, rx * 0.6, 2.2, ramp('#6fa84a'), 0) } // moss on the back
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
  const hx = cx + bw - 1, hy = cy - bh - 1 + (s === 2 ? -1 : 0), hr = [5.5, 6, 6.5][s]
  // ears: tall with dark tips
  for (const d of [-1, 1]) { const ex = hx + d * 3; poly(g, [[ex - 2, hy - hr + 2], [ex + d * 1 - 0, hy - hr - 6 - s * 2], [ex + 2, hy - hr + 2]], a.base); poly(g, [[ex - 1, hy - hr - 2 - s * 2], [ex + d * 1, hy - hr - 6 - s * 2], [ex + 1, hy - hr - 2 - s * 2]], c.base) }
  if (s === 2) { for (let i = 0; i < 4; i++) bolt(g, cx - 6 + i * 3, cy - bh + 1, 0.9, c.base, INK) } // crackling mane
  orb(g, hx, hy, hr, hr * 0.9, a)
  g.set(hx + 4, hy + 3, c.hi); g.set(hx + 5, hy + 4, c.base) // a spark on the cheek
  eye(g, hx - 1, hy - 2, 3, undefined, s === 2); g.set(hx + hr, hy + 1, INK); smile(g, hx + 1, hy + 2, 3)
  if (s >= 1) { g.line(hx + 3, hy + 1, hx + 8, hy, INK); g.line(hx + 3, hy + 2, hx + 8, hy + 3, INK) } // whiskers
  void b
}

const flurry: Draw = (g, s, { a, b, c }) => { // Frost: a snowball sprite -> an ice fairy -> a crystal yeti
  const base = 41, cx = 24, r = [7.5, 8.5, 12][s], cy = base - r - (s === 1 ? 4 : 0)
  if (s === 1) { for (const d of [-1, 1]) { poly(g, [[cx + d * 4, cy - 2], [cx + d * 16, cy - 10], [cx + d * 13, cy + 1]], b.hi); g.line(cx + d * 5, cy - 2, cx + d * 14, cy - 8, b.base) } } // ice wings
  if (s === 2) { for (const d of [-1, 1]) { orb(g, cx + d * (r + 1), cy + 2, 3.5, 5.5, a, d * 20); crystal(g, cx + d * (r + 2), cy - 3, 6, 2, '#ffffff', b.base) } } // arms with ice shards
  orb(g, cx, cy, r, r * 0.95, a)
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
  if (s >= 1) { const [tx, ty] = pts[0]; poly(g, [[tx, ty], [tx - 4, ty - 8 - s * 2], [tx + 2, ty - 2]], c.base); g.line(tx - 3, ty - 7 - s * 2, tx, ty - 2, c.dark) } // scythe tail
  for (const [i, [x, y]] of pts.entries()) { orb(g, x, y, rr + 0.6, rr, a); if (i % 2) g.line(x - 1, y - 1, x + 1, y - 1, b.base) } // banded body
  const nx = 32, top = base - 14 - s * 3
  g.thick(pts[n - 1][0], pts[n - 1][1], nx, top + 5, a.base, 4) // raised neck
  if (s === 2) { orb(g, nx, top + 4, 8, 7, b, 0); orb(g, nx, top + 5, 5.5, 5, ramp(mix(b.base, '#fff2d0', 0.5)), 0, true) } // hood
  const hr = [4.5, 5, 5.5][s]
  orb(g, nx + 1, top, hr + 1, hr, a)
  if (s === 2) { orb(g, nx + 1, top - hr + 1, 1.6, 1.6, ramp('#3fc0e0'), 0); g.set(nx, top - hr, WHITE) } // gem
  eye(g, nx + 1, top - 2, 3, '#c07a10', s >= 1); g.line(nx + hr + 1, top + 2, nx + hr + 3, top + 3, '#e5484d'); g.set(nx + hr + 4, top + 2, '#e5484d') // tongue
  for (let i = 0; i < 3; i++) g.set(nx - 3 + i * 2, top + 2 + (i % 2), b.dark)
}

const cinder: Draw = (g, s, { a, b, c }) => { // Ember: a fox pup with a flame tail -> a blazing fox -> a fire lion with a burning mane
  const base = 41, cx = 22, bw = [7, 9, 11][s], bh = [5, 6, 7][s], cy = base - bh - 4
  flame(g, cx - bw - 1, cy + 2, 9 + s * 3, 3 + s)
  for (const x of [cx - bw + 2, cx - 1, cx + bw - 4]) { g.rect(x, cy + bh - 2, x + 1, base, a.mid); g.set(x, base, INK); g.set(x + 1, base, INK) }
  orb(g, cx, cy, bw, bh, a)
  orb(g, cx + 2, cy + bh * 0.4, bw * 0.55, bh * 0.4, ramp('#fff0d8'), 0, true)
  const hx = cx + bw - 1, hy = cy - bh, hr = [5.5, 6, 6.5][s]
  if (s === 2) { flame(g, hx - 2, hy + 6, 16, 9) } // the mane is fire
  for (const d of [-1, 1]) { const ex = hx + d * 3; poly(g, [[ex - 2, hy - hr + 2], [ex, hy - hr - 4 - s], [ex + 2, hy - hr + 2]], a.base); g.set(ex, hy - hr - 1, '#ffd84a') }
  orb(g, hx, hy, hr, hr * 0.9, a)
  orb(g, hx + 3, hy + 2, 3, 2, ramp('#fff0d8'), 0, true) // muzzle
  eye(g, hx - 1, hy - 2, 3, '#b03a12', s === 2); g.set(hx + hr, hy + 1, INK); smile(g, hx + 2, hy + 2, 3)
  if (s >= 1) { flame(g, hx - 1, hy - hr + 1, 5, 2) } // a flame tuft
  void b; void c
}

const magmite: Draw = (g, s, { a, b, c }) => { // Magma: a lava drop in a crust -> a shelled lava crab -> a walking volcano
  const base = 41, cx = 24, r = [7, 10, 12.5][s], cy = base - r * 0.8
  if (s >= 1) { for (const d of [-1, 1]) { orb(g, cx + d * (r + 3), cy - 2, 3.2, 2.6, b); poly(g, [[cx + d * (r + 3), cy - 4], [cx + d * (r + 6), cy - 7], [cx + d * (r + 4), cy - 2]], b.base) } } // claws
  for (let i = 0; i < (s ? 3 : 0); i++) for (const d of [-1, 1]) g.line(cx + d * (r - 2 - i * 3), cy + r * 0.5, cx + d * (r + 1 - i * 3), base, b.dark) // legs
  orb(g, cx, cy, r + 1, r * 0.8, ramp(c.base)) // molten body
  orb(g, cx, cy - r * 0.25, r, r * 0.55, b) // the crust shell on top
  for (let i = 0; i < 3 + s * 2; i++) { const x = cx - r + 3 + ((i * 5) % (2 * r - 4)), y = cy - r * 0.45 + (i % 3); g.line(x, y, x + 1, y + 2, '#ffb03a') } // glowing cracks
  if (s === 2) { poly(g, [[cx - 4, cy - r * 0.7], [cx - 2, cy - r - 5], [cx + 2, cy - r - 5], [cx + 4, cy - r * 0.7]], b.dark); flame(g, cx, cy - r - 5, 8, 3) } // the volcano erupts
  eye(g, cx - 4, cy, 3, '#ffd84a', true); eye(g, cx + 2, cy, 3, '#ffd84a', true)
  g.line(cx - 2, cy + 5, cx + 2, cy + 5, INK)
  void a
}

const gloom: Draw = (g, s, { a, b, c }) => { // Shade: a sleepy night owlet -> a dusk bat-owl -> a moon raven with a crescent crown
  const base = 41, r = [7, 8.5, 10][s], cx = 24, cy = base - r - 2
  for (const x of [cx - 3, cx + 2]) { g.line(x, base - 2, x, base, c.base); g.line(x - 1, base, x + 1, base, c.base) }
  if (s >= 1) { for (const d of [-1, 1]) poly(g, [[cx + d * (r - 2), cy - 3], [cx + d * (r + 9 + s * 2), cy - 8 - s * 2], [cx + d * (r + 7), cy - 2], [cx + d * (r + 9 + s), cy + 3], [cx + d * (r + 4), cy + 1], [cx + d * (r + 2), cy + 6]], b.base) } // bat wings
  orb(g, cx, cy, r, r * 0.98, a)
  for (const d of [-1, 1]) poly(g, [[cx + d * (r - 5), cy - r + 2], [cx + d * (r - 1), cy - r - 4 - s], [cx + d * (r - 1), cy - r + 3]], a.base) // ear tufts
  orb(g, cx, cy + r * 0.45, r * 0.55, r * 0.42, ramp(mix(a.base, '#d8c8ff', 0.5)), 0, true)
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
  for (const [i, [x, y]] of pts.entries()) { orb(g, x, y, rr + 0.8, rr, a); g.set(x, y + rr - 1, '#fff0c8'); if (i % 2 === 0) poly(g, [[x - 1, y - rr], [x, y - rr - 2], [x + 1, y - rr]], c.base) }
  const hx = 39, hy = base - 20 - s * 2
  g.thick(pts[n - 1][0], pts[n - 1][1], hx - 3, hy + 3, a.base, 5)
  orb(g, hx, hy, 6, 5, a); orb(g, hx + 4, hy + 2, 3, 2.4, a)
  for (const d of [0, 3]) poly(g, [[hx - 3 + d, hy - 3], [hx - 6 + d, hy - 9 - s * 2], [hx - 1 + d, hy - 4]], c.base) // horns
  eye(g, hx, hy - 2, 3, '#d8a020', true); g.set(hx + 6, hy + 1, INK)
  if (s === 2) { g.line(hx + 6, hy + 3, hx + 10, hy + 6, c.base); g.line(hx + 6, hy + 4, hx + 9, hy + 8, c.base) } // whiskers
}

// ---- palettes ---------------------------------------------------------------------------------------------------
const P = (a: C, b: C, c: C): FamCols => ({ a: ramp(a), b: ramp(b), c: ramp(c) })
/** The surface each family's skin gets in the polish pass, and which colour carries it ('b' for magmite's rock shell). */
const SKIN: Record<string, [Texture, 'a' | 'b']> = {
  sprout: ['speckle', 'a'], moth: ['fur', 'a'], chirp: ['feather', 'a'], puddle: ['scale', 'a'], pebble: ['crack', 'a'], zap: ['fur', 'a'],
  flurry: ['frost', 'b'], dune: ['grain', 'a'], cinder: ['fur', 'a'], magmite: ['crack', 'b'], gloom: ['star', 'a'], wyrm: ['scale', 'a'],
}
const FAMS: Record<string, { draw: Draw; normal: FamCols; shiny: FamCols }> = {
  sprout: { draw: sprout, normal: P('#7ccf5a', '#3f9e3a', '#b97a3a'), shiny: P('#f0c44a', '#d47a2a', '#b97a3a') },
  moth: { draw: moth, normal: P('#f3e7c4', '#b9d86a', '#f2c230'), shiny: P('#f8d8ec', '#e07ac0', '#7fd8ff') },
  chirp: { draw: chirp, normal: P('#6fb4f2', '#3f7fd0', '#f2c230'), shiny: P('#f6a8c8', '#d05a8a', '#ffe070') },
  puddle: { draw: puddle, normal: P('#4aa3ef', '#2f6fbf', '#f2c230'), shiny: P('#b48cf2', '#7a4ad0', '#ffe070') },
  pebble: { draw: pebble, normal: P('#a89478', '#7a6a50', '#6fa84a'), shiny: P('#8fb0d0', '#5a7a98', '#e0f0ff') },
  zap: { draw: zap, normal: P('#3fc8c0', '#1f7a90', '#ffe14a'), shiny: P('#b07af2', '#5a2aa0', '#9fe8ff') },
  flurry: { draw: flurry, normal: P('#dff4ff', '#7fcbe6', '#ffffff'), shiny: P('#ffe4f4', '#e8a0d0', '#ffffff') },
  dune: { draw: dune, normal: P('#e3b86a', '#a8743a', '#7a4a20'), shiny: P('#9fd49a', '#4a8a4a', '#2a5a2a') },
  cinder: { draw: cinder, normal: P('#f27a3a', '#c04a1a', '#ffd84a'), shiny: P('#5ab8f2', '#2a6ac0', '#c8f0ff') },
  magmite: { draw: magmite, normal: P('#c0392b', '#5a4a4a', '#ff7a2a'), shiny: P('#3a6a9a', '#2a2a3a', '#5ae0ff') },
  gloom: { draw: gloom, normal: P('#5a4590', '#3a2a66', '#f2c230'), shiny: P('#e8e4f4', '#a8a0c8', '#ff7ab0') },
  wyrm: { draw: wyrm, normal: P('#4a72de', '#7f9cff', '#f2c230'), shiny: P('#d8dce8', '#a8b4d0', '#ff8ad0') },
}

const cache = new Map<string, { w: number; h: number; rects: PixelRect[] }>()
export function critterPixels(familyId: string, stage: number, shiny = false) {
  const key = `${familyId}:${stage}:${shiny}`
  const hit = cache.get(key); if (hit) return hit
  const f = FAMS[familyId], g = new G(CW, CH, RES)
  if (f) {
    const cols = shiny ? f.shiny : f.normal, [tex, skin] = SKIN[familyId] ?? ['none', 'a']
    f.draw(g, Math.max(0, Math.min(2, stage)), cols)
    polish(g, [cols.a, cols.b, cols.c], tex, cols[skin])
  }
  if (shiny && f) for (const [x, y] of [[3, 6], [43, 4], [41, 30]] as const) { g.set(x, y, '#fff6a0'); g.set(x - 1, y, '#ffe070'); g.set(x + 1, y, '#ffe070'); g.set(x, y - 1, '#ffe070'); g.set(x, y + 1, '#ffe070') } // shiny sparkles
  const out = { w: g.w, h: g.h, rects: toRects(g) }
  cache.set(key, out); return out
}
