// Tree species. Session length still decides the size class (sprout, pine, oak, palm: see forest.ts); the species inside a size class
// is picked from the session id, so every tree keeps its species forever and every device draws the same forest.
import { hash01 } from './forest3d/layout'
import type { TreeKind } from './trees'

export type Grown = Exclude<TreeKind, 'withered' | 'sprout'>
export interface Species { id: string; tier: Grown; name: string; emoji: string }

export const SPECIES: Species[] = [
  { id: 'pine', tier: 'pine', name: 'Pine', emoji: '🌲' },
  { id: 'spruce', tier: 'pine', name: 'Spruce', emoji: '🌲' },
  { id: 'cypress', tier: 'pine', name: 'Cypress', emoji: '🌲' },
  { id: 'bamboo', tier: 'pine', name: 'Bamboo', emoji: '🎋' },
  { id: 'cactus', tier: 'pine', name: 'Cactus', emoji: '🌵' },
  { id: 'oak', tier: 'oak', name: 'Oak', emoji: '🌳' },
  { id: 'birch', tier: 'oak', name: 'Birch', emoji: '🌳' },
  { id: 'acacia', tier: 'oak', name: 'Acacia', emoji: '🌳' },
  { id: 'cherry', tier: 'oak', name: 'Cherry blossom', emoji: '🌸' },
  { id: 'maple', tier: 'oak', name: 'Maple', emoji: '🍁' },
  { id: 'willow', tier: 'oak', name: 'Willow', emoji: '🌳' },
  { id: 'palm', tier: 'palm', name: 'Palm', emoji: '🌴' },
  { id: 'coconut', tier: 'palm', name: 'Coconut palm', emoji: '🥥' },
  { id: 'baobab', tier: 'palm', name: 'Baobab', emoji: '🌳' },
  { id: 'redwood', tier: 'palm', name: 'Redwood', emoji: '🌲' },
]
export const speciesById = (id: string) => SPECIES.find((s) => s.id === id)
export const speciesOfTier = (tier: Grown) => SPECIES.filter((s) => s.tier === tier)

/** Each themed pack grows its own kinds of trees (the first of each list is the common one, as with the default set). */
const SET_SPECIES: Record<string, Record<Grown, string[]>> = {
  blossom: { pine: ['bamboo', 'cypress'], oak: ['cherry', 'willow', 'birch'], palm: ['cherry', 'willow'] },
  autumn: { pine: ['spruce', 'maple'], oak: ['maple', 'birch', 'oak'], palm: ['maple', 'redwood', 'birch'] },
  orchard: { pine: ['cypress', 'birch'], oak: ['oak', 'acacia'], palm: ['oak', 'coconut'] },
}
export function speciesInSet(tier: Grown, sessionId: string, set = 'default'): Species {
  const ids = SET_SPECIES[set]?.[tier]
  if (!ids) return speciesFor(tier, sessionId)
  const r = hash01(`${sessionId}:species`)
  const pick = r < 0.5 ? ids[0] : ids[1 + Math.min(ids.length - 2, Math.floor(((r - 0.5) / 0.5) * (ids.length - 1)))]
  return speciesById(pick) ?? speciesFor(tier, sessionId)
}

/** The classic tree of each size class is the most common (half of them); the others share the rest. */
export function speciesFor(tier: Grown, sessionId: string): Species {
  const list = speciesOfTier(tier), r = hash01(`${sessionId}:species`)
  if (r < 0.5) return list[0]
  const others = list.slice(1)
  return others[Math.min(others.length - 1, Math.floor(((r - 0.5) / 0.5) * others.length))]
}
