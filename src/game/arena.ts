// The fight scene's brain, kept pure so it can be tested: who stands where, and who strikes on each blow.
// Nothing here is stored: the scene is a picture of today's (or a replayed day's) derived battle.
import { UNITS } from './unitTypes'
import type { Sfx } from '../sound'

export interface Fighter { key: string; type: string; x: number; row: number; bottom: number; z: number; w?: number; back?: boolean; pet?: { species: string; potion: string; mount: boolean } } // x and bottom in % of the stage, row 0 = front, row -1 = a companion
export const RANGED = new Set(['archer', 'mage'])
type Companions = { pet?: { species: string; potion: string } | null; mount?: { species: string; potion: string } | null }

/** The stage has depth: the further back something stands, the higher up and smaller it is drawn, and the lower its z.
 * Left of the hero (which stands at about 33-56%) there are two lanes so nobody covers anybody else:
 * - front, on the ground, left to right: the mount, the pet, then your partner critter right next to the hero
 * - back, on the far grass: the army, smaller, once anyone stands in front of it.
 * Widths (w) are in % of the stage width too, so the whole layout lives here. */
export const LANES = { front: { bottom: 1, z: 14 }, back: { bottom: 31, z: 8 } }

/** Where your partner critter stands: in the front lane, right next to the hero, after the mount and pet. */
export const partnerSlot = (c?: Companions) => ({ x: c?.mount && c?.pet ? 22 : c?.mount ? 17 : c?.pet ? 13 : 16, w: c?.mount && c?.pet ? 12 : 14, ...LANES.front })

/** The army as a formation behind the hero: up to 4 columns of 3, in the fixed unit order (knights and squires in front),
 * plus your mount and pet, who fight too. `partner` says whether a partner critter stands in the front lane. */
export function formation(counts: Record<string, number>, companions?: Companions, partner = false): Fighter[] {
  const order = ['knight', 'squire', 'archer', 'mage'].filter((t) => UNITS.some((u) => u.id === t))
  const list: string[] = []
  for (const t of order) for (let i = 0; i < (counts[t] ?? 0); i++) list.push(t)
  const crowded = !!(companions?.pet || companions?.mount || partner) // someone stands in front: the army moves to the back lane
  const army: Fighter[] = list.map((type, i) => {
    const col = Math.floor(i / 3), row = i % 3
    return crowded
      ? { key: `${type}${i}`, type, x: 27 - Math.floor(i / 2) * 4.6 - (i % 2) * 2.3, row, bottom: LANES.back.bottom - (i % 2) * 4, z: LANES.back.z + (i % 2), back: true } // two staggered lines, up to 6 deep
      : { key: `${type}${i}`, type, x: 20 - col * 6.5, row, bottom: 9 + row * 8, z: 10 - row }
  })
  const pets: Fighter[] = []
  if (companions?.mount) pets.push({ key: 'mount', type: 'mount', x: 0, w: 17, row: -1, ...LANES.front, pet: { ...companions.mount, mount: true } })
  if (companions?.pet) pets.push({ key: 'pet', type: 'pet', row: -1, ...(companions.mount ? { x: 13, w: 11 } : { x: 1, w: 13 }), ...LANES.front, z: LANES.front.z - 1, pet: { ...companions.pet, mount: false } })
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
