// The fight scene's brain, kept pure so it can be tested: who stands where, and who strikes on each blow.
// Nothing here is stored: the scene is a picture of today's (or a replayed day's) derived battle.
import { UNITS } from './unitTypes'
import type { Sfx } from '../sound'

export interface Fighter { key: string; type: string; x: number; row: number; pet?: { species: string; potion: string; mount: boolean } } // x in % of the stage width, row 0 = front, row -1 = in front of everyone
export const RANGED = new Set(['archer', 'mage'])

/** The army as a formation behind the hero: up to 4 columns of 3, in the fixed unit order (knights and squires in front). */
export function formation(counts: Record<string, number>, companions?: { pet?: { species: string; potion: string } | null; mount?: { species: string; potion: string } | null }): Fighter[] {
  const order = ['knight', 'squire', 'archer', 'mage'].filter((t) => UNITS.some((u) => u.id === t))
  const list: string[] = []
  for (const t of order) for (let i = 0; i < (counts[t] ?? 0); i++) list.push(t)
  const army: Fighter[] = list.map((type, i) => ({ key: `${type}${i}`, type, x: 20 - Math.floor(i / 3) * 6.5, row: i % 3 }))
  // your chosen mount and pet stand in front of the army and fight too
  const pets: Fighter[] = []
  // they stand in front of the hero at its feet and are drawn larger than army units, so they read clearly
  const both = !!(companions?.mount && companions?.pet)
  if (companions?.mount) pets.push({ key: 'mount', type: 'mount', x: both ? 1 : 4, row: -1, pet: { ...companions.mount, mount: true } })
  if (companions?.pet) pets.push({ key: 'pet', type: 'pet', x: both ? 21 : 12, row: -1, pet: { ...companions.pet, mount: false } })
  return [...army, ...pets]
}

/** Who joins the hero's strike on blow number n: round robin through the army (none when there is no army). */
export const supporterFor = (fighters: Fighter[], n: number): Fighter | null => (fighters.length ? fighters[n % fighters.length] : null)

/** Which sound the strike makes. Big hits (a fifth of the enemy's HP or more) and the killing blow sound heavier. */
export function sfxFor(damage: number, hp: number, defeated: boolean, supporter: Fighter | null): Sfx[] {
  const heavy = defeated || damage >= hp * 0.2
  const out: Sfx[] = ['slash', heavy ? 'bigHit' : 'hit']
  if (supporter?.type === 'archer') out.push('arrow')
  if (supporter?.type === 'mage') out.push('magic')
  if (defeated) out.push('victory')
  return out
}
