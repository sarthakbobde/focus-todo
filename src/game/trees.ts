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
