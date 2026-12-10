// Pets, eggs, potions and mounts. Like everything else here it is DERIVED: drops come from your finished sessions (a hash of
// the session id decides, so every device and every re-run agrees), and the only things stored are your own actions, as
// append-only cost-0 `unlock` records:
//   hatch:<species>:<potion>        one pet per combination, so two devices hatching the same pet make one record
//   feed:<foodDropId>@<species>:<potion>   one record per food item; each food can only be eaten once
// Your inventory is drops minus what you used. Nothing here needs the server to know what a pet is.
import { sessionDay } from '../reports/compute'
import { addDays, dayKey } from '../time'
import type { Session, Unlock } from '../types'
import { PETS } from './balance'
import { isBossDay } from './enemies'
import { LOOT, arrivals } from './journey'
import { POTIONS, SPECIES, potion, species } from './petTypes'
import { analyzeSessions } from './xp'

export type DropKind = 'egg' | 'potion' | 'food'
export interface Drop { id: string; kind: DropKind; what: string; at: number; day: string }

// A small, stable string hash (FNV-1a with a final mix) mapped to [0, 1).
export function roll(s: string): number {
  let x = 2166136261
  for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619) }
  x ^= x >>> 15; x = Math.imul(x, 2246822519); x ^= x >>> 13
  return (x >>> 0) / 2 ** 32
}

export const petKey = (speciesId: string, potionId: string) => `${speciesId}:${potionId}`
export const hatchId = (speciesId: string, potionId: string) => `hatch:${petKey(speciesId, potionId)}`
export const feedId = (foodId: string, key: string) => `feed:${foodId}@${key}`

const pickPotion = (seed: string) => {
  const total = POTIONS.reduce((a, p) => a + p.weight, 0)
  let r = roll(seed) * total
  for (const p of POTIONS) { if (r < p.weight) return p.id; r -= p.weight }
  return POTIONS[0].id
}

/** Everything your finished sessions have dropped so far, oldest first. Abandoned and deleted sessions drop nothing. */
export function dropsFrom(sessions: Session[], tz: string): Drop[] {
  const out: Drop[] = []
  let walked = 0 // focus minutes so far, oldest first: where on the Long Road each session ends
  for (const { session: s, minutes } of analyzeSessions(sessions).rows) {
    const luck = Math.min(PETS.maxLuck, Math.max(PETS.minLuck, s.durationMs / 60_000 / PETS.refMinutes))
    const day = sessionDay(s, tz), at = s.startedAt + s.durationMs
    if (roll(`egg:${s.id}`) < PETS.eggChance * luck) {
      // Dragon eggs only turn up on boss days, and then about half of the eggs are dragons.
      const dragon = isBossDay(day) && roll(`egg-dragon:${s.id}`) < PETS.dragonShare
      const pool = SPECIES.filter((x) => !x.rare)
      out.push({ id: `egg:${s.id}`, kind: 'egg', what: dragon ? 'dragon' : pool[Math.floor(roll(`egg-kind:${s.id}`) * pool.length)].id, at, day })
    }
    if (roll(`potion:${s.id}`) < PETS.potionChance * luck) {
      out.push({ id: `potion:${s.id}`, kind: 'potion', what: pickPotion(`potion-kind:${s.id}`), at, day })
    }
    if (roll(`food:${s.id}`) < PETS.foodChance * luck) out.push({ id: `food:${s.id}`, kind: 'food', what: 'treat', at, day })
    // The Long Road: arriving at a landmark hands over its pack (see LOOT in journey.ts)
    for (const { landmark: l, lap } of arrivals(walked, walked + minutes)) {
      const pack = LOOT[l.id], key = `road:${lap}:${l.id}`
      if (!pack) continue
      pack.eggs.forEach((e, i) => { const pool = SPECIES.filter((x) => !x.rare); out.push({ id: `egg:${key}:${i}`, kind: 'egg', what: e ?? pool[Math.floor(roll(`egg-kind:${key}:${i}`) * pool.length)].id, at, day }) })
      pack.potions.forEach((p, i) => { out.push({ id: `potion:${key}:${i}`, kind: 'potion', what: p ?? pickPotion(`potion-kind:${key}:${i}`), at, day }) })
      for (let i = 0; i < pack.treats; i++) out.push({ id: `food:${key}:${i}`, kind: 'food', what: 'treat', at, day })
    }
    walked += minutes
  }
  return out.sort((a, b) => a.at - b.at || a.id.localeCompare(b.id))
}

export interface Pet { key: string; species: string; potion: string; hatchedAt: number; feeds: number; mountAt: number | null }
export const isMount = (p: Pet) => p.feeds >= PETS.feedsToMount

export interface Stable {
  drops: Drop[]
  pets: Pet[] // in hatch order
  eggs: Record<string, number>; potions: Record<string, number> // what you still hold, by species / potion id
  food: number; nextFood: string | null // treats still uneaten, and the id of the next one to spend
}

const byTime = (a: Unlock, b: Unlock) => a.updatedAt - b.updatedAt || a.id.localeCompare(b.id)

export function stableOf(sessions: Session[], unlocks: Unlock[], tz: string): Stable {
  const drops = dropsFrom(sessions, tz)
  const live = unlocks.filter((u) => !u.deleted).sort(byTime)
  const pets = new Map<string, Pet>()
  for (const u of live) {
    if (!u.id.startsWith('hatch:')) continue
    const [s, p] = u.id.slice(6).split(':')
    if (!species(s) || !potion(p) || pets.has(petKey(s, p))) continue
    pets.set(petKey(s, p), { key: petKey(s, p), species: s, potion: p, hatchedAt: u.updatedAt, feeds: 0, mountAt: null })
  }
  const real = new Set(drops.filter((d) => d.kind === 'food').map((d) => d.id)), eaten = new Set<string>()
  for (const u of live) { // the earliest record claims a food; a later one for the same food (another device) is ignored
    if (!u.id.startsWith('feed:')) continue
    const at = u.id.lastIndexOf('@'), foodId = u.id.slice(5, at), pet = pets.get(u.id.slice(at + 1))
    if (at < 0 || !real.has(foodId) || eaten.has(foodId) || !pet || pet.feeds >= PETS.feedsToMount) continue
    eaten.add(foodId); pet.feeds++
    if (pet.feeds === PETS.feedsToMount) pet.mountAt = u.updatedAt
  }
  const eggs: Record<string, number> = {}, potions: Record<string, number> = {}
  for (const d of drops) if (d.kind === 'egg') eggs[d.what] = (eggs[d.what] ?? 0) + 1; else if (d.kind === 'potion') potions[d.what] = (potions[d.what] ?? 0) + 1
  for (const p of pets.values()) { eggs[p.species] = Math.max(0, (eggs[p.species] ?? 0) - 1); potions[p.potion] = Math.max(0, (potions[p.potion] ?? 0) - 1) }
  const left = drops.filter((d) => d.kind === 'food' && !eaten.has(d.id))
  return { drops, pets: [...pets.values()], eggs, potions, food: left.length, nextFood: left[0]?.id ?? null }
}

/** The next boss day on or after `day` (dragon eggs only drop then). */
export function nextBossDay(day: string): string { let d = day; while (!isBossDay(d)) d = addDays(d, 1); return d }

/** Why you cannot hatch this pet right now (null = you can). */
export function hatchBlock(st: Stable, speciesId: string, potionId: string): string | null {
  if (!species(speciesId) || !potion(potionId)) return 'Unknown egg or potion.'
  if (st.pets.some((p) => p.key === petKey(speciesId, potionId))) return 'You already have that pet.'
  if ((st.eggs[speciesId] ?? 0) < 1) return `You have no ${species(speciesId)!.name} egg.`
  if ((st.potions[potionId] ?? 0) < 1) return `You have no ${potion(potionId)!.name} potion.`
  return null
}
export function feedBlock(st: Stable, key: string): string | null {
  const pet = st.pets.find((p) => p.key === key)
  if (!pet) return 'Hatch that pet first.'
  if (isMount(pet)) return 'It is already a mount.'
  if (!st.nextFood) return 'You have no food. Finished sessions drop treats.'
  return null
}

/** The damage bonus your collection gave on a given local day: a pet counts from the day it hatched, a mount from the day it grew. */
export function petBonusOn(pets: Pet[], day: string, tz: string) {
  let n = 0, m = 0
  for (const p of pets) {
    if (dayKey(p.hatchedAt, tz) > day) continue
    if (p.mountAt !== null && dayKey(p.mountAt, tz) <= day) m++; else n++
  }
  return { pets: n, mounts: m, bonus: Math.min(PETS.bonusCap, n * PETS.petBonus + m * PETS.mountBonus) }
}

/** Equipped pet / mount keys, ignoring anything you do not actually have (settings can arrive before the record does). */
export function companions(st: Stable, pet: string, mount: string) {
  const p = st.pets.find((x) => x.key === pet), m = st.pets.find((x) => x.key === mount && isMount(x))
  return { pet: p ?? null, mount: m ?? null }
}
