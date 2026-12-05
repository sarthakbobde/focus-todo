// Plain data for the pet collection (no imports, so nothing can form a cycle). A pet is a species hatched with a potion.
export interface Species { id: string; name: string; rare?: boolean; blurb: string }
export interface Potion { id: string; name: string; weight: number; body: string; belly: string }

export const SPECIES: Species[] = [
  { id: 'wolf', name: 'Wolf', blurb: 'Loyal and always nearby.' },
  { id: 'fox', name: 'Fox', blurb: 'Quick, clever and a bit vain.' },
  { id: 'owl', name: 'Owl', blurb: 'Stays up late so you do not have to.' },
  { id: 'slime', name: 'Slime', blurb: 'Wobbly, happy, and everywhere.' },
  { id: 'dragon', name: 'Dragon', rare: true, blurb: 'Only hatches from eggs found on boss days.' },
]
export const POTIONS: Potion[] = [
  { id: 'base', name: 'Base', weight: 4, body: '#a9b2c0', belly: '#e9edf3' },
  { id: 'sand', name: 'Sand', weight: 3, body: '#d9a45c', belly: '#f6e2b8' },
  { id: 'frost', name: 'Frost', weight: 3, body: '#6fb7e8', belly: '#e1f3ff' },
  { id: 'shadow', name: 'Shadow', weight: 2, body: '#5b4a8a', belly: '#b9a9e0' },
  { id: 'ruby', name: 'Ruby', weight: 2, body: '#d8434e', belly: '#ffc9cc' },
  { id: 'golden', name: 'Golden', weight: 1, body: '#f2c230', belly: '#fff3b0' },
]
export const species = (id: string) => SPECIES.find((s) => s.id === id)
export const potion = (id: string) => POTIONS.find((p) => p.id === id)
export const petName = (key: string) => { const [s, p] = key.split(':'); return `${potion(p)?.name ?? p} ${species(s)?.name ?? s}` }
