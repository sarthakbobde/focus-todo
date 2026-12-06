// Where every tree stands in the 3D forest. Pure and deterministic: the same history always gives the same forest,
// so it does not reshuffle when you reopen the tab, and the layout can be unit tested without WebGL.
import type { TreeKind } from '../trees'

export interface TreeInfo { id: string; kind: TreeKind; species: string; minutes: number; startedAt: number; day: string; title: string; set?: string }
export interface Placed extends TreeInfo { x: number; z: number; rot: number; scale: number; index: number }

export const SPACING = 2.1
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5)) // ~137.5 degrees

// xmur3 string hash -> 0..1, so each tree's small random offsets depend only on its id.
export function hash01(s: string): number {
  let h = 1779033703 ^ s.length
  for (let i = 0; i < s.length; i++) { h = Math.imul(h ^ s.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19) }
  h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

// A few species are naturally bigger or smaller than their size class (a redwood is tall, so it is drawn a little smaller to fit).
const SIZE: Record<string, number> = { spruce: 0.95, redwood: 0.72 }
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

// Longer sessions grow bigger trees (within a species), so effort is visible at a glance.
export function scaleFor(kind: TreeKind, minutes: number): number {
  switch (kind) {
    case 'withered': return 0.85
    case 'sprout': return 0.7 + 0.25 * clamp(minutes / 15, 0, 1)
    case 'pine': return 0.9 + 0.3 * clamp((minutes - 15) / 15, 0, 1)
    case 'oak': return 1 + 0.3 * clamp((minutes - 30) / 30, 0, 1)
    case 'palm': return 1.1 + 0.4 * clamp((minutes - 60) / 60, 0, 1)
  }
}

/** Sunflower (phyllotaxis) spiral: evenly spaced with no rows or gaps. Oldest tree at the centre, newest at the rim,
 *  so the forest literally grows outward as you focus. */
export function layoutForest(trees: TreeInfo[], spacing = SPACING): Placed[] {
  const ordered = [...trees].sort((a, b) => a.startedAt - b.startedAt || (a.id < b.id ? -1 : 1))
  return ordered.map((t, index) => {
    const r = spacing * Math.sqrt(index + 0.6), a = index * GOLDEN_ANGLE
    const jx = (hash01(t.id + 'x') - 0.5) * 0.24 * spacing, jz = (hash01(t.id + 'z') - 0.5) * 0.24 * spacing
    return { ...t, index, x: Math.cos(a) * r + jx, z: Math.sin(a) * r + jz, rot: hash01(t.id + 'r') * Math.PI * 2, scale: scaleFor(t.kind, t.minutes) * (SIZE[t.species] ?? 1) * (0.94 + hash01(t.id + 's') * 0.12) }
  })
}

/** Radius of the circle that contains the whole forest (with a margin). */
export const forestRadius = (count: number, spacing = SPACING) => spacing * Math.sqrt(count + 1) + spacing * 1.5

/** The scene shows the most recent trees only: it keeps the scene fast and readable on a long history. */
export const MAX_TREES = 600
export const recentTrees = <T extends { startedAt: number }>(trees: T[], max = MAX_TREES): T[] =>
  trees.length <= max ? trees : [...trees].sort((a, b) => a.startedAt - b.startedAt).slice(-max)
