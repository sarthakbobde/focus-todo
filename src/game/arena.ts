// The fight scene's brain, kept pure so it can be tested: who stands where, and who strikes on each blow.
// Nothing here is stored: the scene is a picture of today's (or a replayed day's) derived battle.
import { UNITS } from './unitTypes'
import type { Sfx } from '../sound'

export interface Fighter { key: string; type: string; x: number; row: number; rank: number; bottom: number; z: number; w: number; pet?: { species: string; potion: string; mount: boolean } } // x, bottom in % of the stage, w in cqw; rank 0 = front, -1 = a companion
export const RANGED = new Set(['archer', 'mage'])
type Companions = { pet?: { species: string; potion: string } | null; mount?: { species: string; potion: string } | null }

/** The scene is army against army. Every sprite is drawn at a pixel scale (stage-width % per sprite pixel), so sizes
 * always agree: the troops on both sides share one scale, and the two champions, your hero and the boss, are bigger. */
export const SCALE = { troop: 0.33, hero: 0.5, leader: 0.6, boss: 0.72, critter: 0.28, mount: 0.33, pet: 0.26 }
export const SPRITE_W = { hero: 52, unit: 32, enemy: 30, critter: 48, pet: 52 }
const w = (px: number, scale: number) => Math.round(px * scale * 10) / 10

/** Your army stands in ranks of three behind the hero, each rank further back (higher up, drawn behind). When a mount or
 * pet stands in front on the ground, the ranks step back a little so nobody's feet are hidden. */
const RANKS = [{ b: 12, z: 9, xs: [13, 6.5, 0] }, { b: 23, z: 6, xs: [17, 10.5, 4] }, { b: 31, z: 4, xs: [14, 8, 2] }, { b: 37, z: 3, xs: [11, 5, 0] }]
const RANKS_BEHIND_PETS = [25, 32, 38, 43]

/** The enemy's troops: two rows in front of the leader. Slots fill in order; a normal day uses the first two. */
export const MINION_SLOTS = [[55, 3, 13], [64, 2, 13], [59, 21, 9], [68, 22, 9], [52, 31, 6], [74, 33, 6]].map(([x, bottom, z]) => ({ x, bottom, z, w: w(SPRITE_W.enemy, SCALE.troop) }))

/** Your partner critter charges out in front of the hero, into the gap between the two sides. */
export const partnerSlot = () => ({ x: 41, bottom: 0, z: 14, w: w(SPRITE_W.critter, SCALE.critter) })

/** The army in the fixed unit order (knights and squires in the front rank), plus your mount and pet, who fight too. */
export function formation(counts: Record<string, number>, companions?: Companions): Fighter[] {
  const order = ['knight', 'squire', 'archer', 'mage'].filter((t) => UNITS.some((u) => u.id === t))
  const list: string[] = []
  for (const t of order) for (let i = 0; i < (counts[t] ?? 0); i++) list.push(t)
  const pets = !!(companions?.pet || companions?.mount)
  const army: Fighter[] = list.map((type, i) => {
    const rank = Math.min(Math.floor(i / 3), RANKS.length - 1), row = i % 3, r = RANKS[rank]
    return { key: `${type}${i}`, type, x: r.xs[row], row, rank, bottom: pets ? RANKS_BEHIND_PETS[rank] : r.b, z: r.z, w: w(SPRITE_W.unit, SCALE.troop) }
  })
  const out: Fighter[] = []
  if (companions?.mount) out.push({ key: 'mount', type: 'mount', x: 0, row: -1, rank: -1, bottom: 0, z: 14, w: w(SPRITE_W.pet, SCALE.mount), pet: { ...companions.mount, mount: true } })
  if (companions?.pet) out.push({ key: 'pet', type: 'pet', x: companions.mount ? 15 : 2, row: -1, rank: -1, bottom: 0, z: 13, w: w(SPRITE_W.pet, SCALE.pet), pet: { ...companions.pet, mount: false } })
  return [...army, ...out]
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
