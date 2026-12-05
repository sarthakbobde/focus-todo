// The plants around the trees: grass, flowers, bushes, rocks and mushrooms. Deterministic, and never placed on a tree.
export type FloraKind = 'grass' | 'flower' | 'bush' | 'rock' | 'mushroom'
export interface Plant { kind: FloraKind; x: number; z: number; rot: number; scale: number; hue: number }

// A small seeded random generator (mulberry32): the same seed always gives the same meadow.
export function rng(seed: number) {
  let a = seed >>> 0
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

/** More levels, a richer forest floor. Capped so the scene stays light. */
export const floraCount = (level: number) => Math.min(420, 70 + Math.max(1, level) * 14)

const WEIGHTS: [FloraKind, number][] = [['grass', 0.5], ['flower', 0.25], ['bush', 0.12], ['rock', 0.08], ['mushroom', 0.05]]
const SCALE: Record<FloraKind, [number, number]> = { grass: [0.7, 1.3], flower: [0.8, 1.2], bush: [0.8, 1.3], rock: [0.5, 1.4], mushroom: [0.7, 1.2] }
export const CLEARANCE = 0.95 // keep clear of every tree trunk

export function scatterFlora(trees: { x: number; z: number }[], radius: number, count: number, seed = 7): Plant[] {
  const rand = rng(seed)
  // spatial hash so checking "is a tree near here?" stays cheap with hundreds of trees
  const CELL = 2, grid = new Map<string, { x: number; z: number }[]>()
  const key = (cx: number, cz: number) => `${cx},${cz}`
  for (const t of trees) { const k = key(Math.floor(t.x / CELL), Math.floor(t.z / CELL)); (grid.get(k) ?? grid.set(k, []).get(k)!).push(t) }
  const nearTree = (x: number, z: number) => {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL)
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const t of grid.get(key(cx + i, cz + j)) ?? []) if ((t.x - x) ** 2 + (t.z - z) ** 2 < CLEARANCE ** 2) return true
    return false
  }
  const pick = () => { let r = rand(), acc = 0; for (const [k, w] of WEIGHTS) { acc += w; if (r < acc) return k } return 'grass' as FloraKind }

  const out: Plant[] = []
  for (let attempts = 0; out.length < count && attempts < count * 8; attempts++) {
    const a = rand() * Math.PI * 2, r = radius * Math.sqrt(rand())
    const x = Math.cos(a) * r, z = Math.sin(a) * r
    if (nearTree(x, z)) continue
    const kind = pick(), [lo, hi] = SCALE[kind]
    out.push({ kind, x, z, rot: rand() * Math.PI * 2, scale: lo + rand() * (hi - lo), hue: rand() })
  }
  return out
}
