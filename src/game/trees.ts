// Tree sets: the same five kinds of tree, drawn differently. The default set is free; the others are unlockables.
export type TreeKind = 'sprout' | 'pine' | 'oak' | 'palm' | 'withered'
type Grown = Exclude<TreeKind, 'withered'>

export const TREE_SETS: Record<string, Record<Grown, { emoji: string; label: string }>> = {
  default: { sprout: { emoji: '🌱', label: 'Sprout' }, pine: { emoji: '🌲', label: 'Pine' }, oak: { emoji: '🌳', label: 'Oak' }, palm: { emoji: '🌴', label: 'Palm' } },
  blossom: { sprout: { emoji: '🌱', label: 'Sprout' }, pine: { emoji: '🌷', label: 'Tulip' }, oak: { emoji: '🌸', label: 'Cherry blossom' }, palm: { emoji: '🌺', label: 'Hibiscus' } },
  autumn: { sprout: { emoji: '🌱', label: 'Sprout' }, pine: { emoji: '🍂', label: 'Fallen leaves' }, oak: { emoji: '🍁', label: 'Maple' }, palm: { emoji: '🎃', label: 'Pumpkin' } },
  orchard: { sprout: { emoji: '🌱', label: 'Sprout' }, pine: { emoji: '🍎', label: 'Apple' }, oak: { emoji: '🍊', label: 'Orange' }, palm: { emoji: '🍇', label: 'Grapes' } },
}
export const WITHERED = { emoji: '🥀', label: 'Withered' }

export const treeGlyph = (kind: TreeKind, set = 'default') => (kind === 'withered' ? WITHERED : (TREE_SETS[set] ?? TREE_SETS.default)[kind])

/** Which tree set a tree planted at `ts` wears: the one equipped at that moment. Without a log (never switched) it is the current set. */
export function treeSetAt(current: string, log: string | undefined, ts: number, since?: number): string {
  if (!log) return since && current !== 'default' && ts < since ? 'default' : current // no history yet: trees older than the set's purchase kept the default look
  let set = current
  for (const part of log.split(',')) {
    const i = part.indexOf(':'), at = +part.slice(0, i)
    if (i > 0 && Number.isFinite(at) && at <= ts) set = part.slice(i + 1)
    else if (i > 0 && Number.isFinite(at)) break
  }
  return set
}
/** The log after switching from `prev` to `next` at `now`. The first switch records that everything before it wore `prev`. */
export function logTreeSet(log: string | undefined, prev: string, next: string, now: number): string {
  const base = log || `0:${prev}`
  return `${base},${now}:${next}`.split(',').slice(-200).join(',')
}

/** The set's purchase time, used as the start of its look when no history was kept yet. */
export const treeSetSince = (set: string, unlocks: { id: string; updatedAt: number; deleted?: boolean }[]) => unlocks.find((u) => u.id === `trees-${set}` && !u.deleted)?.updatedAt
/** A history to start from for someone who bought a set before histories existed: default before the purchase, the set after. */
export const seedTreeLog = (set: string, unlocks: { id: string; updatedAt: number; deleted?: boolean }[]) => {
  const since = set === 'default' ? undefined : treeSetSince(set, unlocks)
  return since ? `0:default,${since}:${set}` : undefined
}
