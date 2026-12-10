// Wild critters: a monster-collecting layer on top of the Long Road. Every finished focus session stirs the tall grass where
// your hero is standing, and a wild critter appears. Throw an orb to catch it; caught critters grow with every focused
// minute after the catch, evolve at level 16 and 32, and your lead critter can challenge the gym of each town on the road.
//
// Like everything else, it is DERIVED: which critter appears, how strong it is, whether it is shiny and whether your orb
// holds are all a hash of the session id. The only things stored are your own actions, as unlock records:
//   wild:<sessionId>   an orb thrown at that encounter; the cost says which orb (0 / 40 / 120 gold)
//   lead:<sessionId>   the critter you made your lead (the newest record wins)
//   weak:<sessionId>:<hp>  your lead wore the wild critter down to <hp>% before the throw (a weaker critter is easier to catch)
//   starter:<family>   the partner you picked before your first catch (the first such record wins)
//   gym:<gymId>        a gym you beat
import { journeyAt, LANDMARKS } from './journey'
import { roll } from './pets'
import { analyzeSessions } from './xp'
import type { Session, Unlock } from '../types'

export type CType = 'leaf' | 'bug' | 'sky' | 'tide' | 'stone' | 'spark' | 'frost' | 'sand' | 'ember' | 'magma' | 'shade' | 'drake'
export const TYPES: Record<CType, { name: string; color: string; light: string; dark: string; icon: string }> = {
  leaf: { name: 'Leaf', color: '#5cb85c', light: '#a8e08a', dark: '#2f7a3a', icon: '🌿' },
  bug: { name: 'Bug', color: '#9bbf3a', light: '#d6ec8a', dark: '#5d7a1c', icon: '🐛' },
  sky: { name: 'Sky', color: '#7fb2f0', light: '#d3e7ff', dark: '#3f6fb0', icon: '🪶' },
  tide: { name: 'Tide', color: '#3d8fe0', light: '#9fd0ff', dark: '#1f5a9e', icon: '💧' },
  stone: { name: 'Stone', color: '#a08a6a', light: '#d4c3a3', dark: '#66553e', icon: '🪨' },
  spark: { name: 'Spark', color: '#f2c230', light: '#fff0a0', dark: '#b08300', icon: '⚡' },
  frost: { name: 'Frost', color: '#8fd8f0', light: '#e6f9ff', dark: '#4a9ab8', icon: '❄️' },
  sand: { name: 'Sand', color: '#e0b56a', light: '#f8e2b0', dark: '#a87a35', icon: '🏜️' },
  ember: { name: 'Ember', color: '#f07030', light: '#ffc08a', dark: '#b03a12', icon: '🔥' },
  magma: { name: 'Magma', color: '#c0392b', light: '#ff9f6a', dark: '#6e1a12', icon: '🌋' },
  shade: { name: 'Shade', color: '#6a4fa0', light: '#b9a3e6', dark: '#3a2766', icon: '🌙' },
  drake: { name: 'Drake', color: '#4a6fd8', light: '#a9c0ff', dark: '#26398a', icon: '🐉' },
}

/** Who beats whom (double damage in a gym fight). */
export const BEATS: Record<CType, CType[]> = {
  leaf: ['tide', 'stone', 'sand'], bug: ['leaf', 'shade'], sky: ['leaf', 'bug'], tide: ['ember', 'stone', 'sand', 'magma'],
  stone: ['sky', 'spark', 'ember', 'frost'], spark: ['tide', 'sky'], frost: ['sky', 'leaf', 'drake', 'sand'], sand: ['spark', 'ember', 'magma'],
  ember: ['leaf', 'bug', 'frost'], magma: ['frost', 'stone', 'bug'], shade: ['spark', 'shade'], drake: ['drake', 'magma'],
}

export type Shape = 'blob' | 'beast' | 'bird' | 'fish' | 'serpent' | 'bug'
export type Rarity = 'common' | 'uncommon' | 'rare' | 'legend'
export interface Family { id: string; type: CType; shape: Shape; rarity: Rarity; names: [string, string, string]; blurb: string }

export const FAMILIES: Family[] = [
  { id: 'sprout', type: 'leaf', shape: 'blob', rarity: 'common', names: ['Sproutle', 'Thornip', 'Bramblord'], blurb: 'Naps in sunbeams. Grows a leaf for every quiet hour.' },
  { id: 'moth', type: 'bug', shape: 'bug', rarity: 'common', names: ['Mothlet', 'Silkwing', 'Lunamoth'], blurb: 'Drawn to desk lamps. Very good at sitting still.' },
  { id: 'chirp', type: 'sky', shape: 'bird', rarity: 'common', names: ['Chirpip', 'Galecrest', 'Stormaw'], blurb: 'Sings at sunrise, which is when the best work starts.' },
  { id: 'puddle', type: 'tide', shape: 'fish', rarity: 'common', names: ['Puddlit', 'Ripplash', 'Tsunarch'], blurb: 'Calm on top, a current underneath.' },
  { id: 'pebble', type: 'stone', shape: 'beast', rarity: 'common', names: ['Pebbul', 'Bouldox', 'Monolorn'], blurb: 'Takes a long time to start. Impossible to stop.' },
  { id: 'zap', type: 'spark', shape: 'beast', rarity: 'uncommon', names: ['Zaplet', 'Voltwhisk', 'Thundrox'], blurb: 'Its tail crackles whenever someone opens a new tab.' },
  { id: 'flurry', type: 'frost', shape: 'blob', rarity: 'uncommon', names: ['Flurfin', 'Glacielle', 'Blizzaroth'], blurb: 'Keeps a cool head under any deadline.' },
  { id: 'dune', type: 'sand', shape: 'serpent', rarity: 'uncommon', names: ['Dunelet', 'Sandscythe', 'Mirageon'], blurb: 'Hides under "tomorrow". Bites procrastinators.' },
  { id: 'cinder', type: 'ember', shape: 'beast', rarity: 'uncommon', names: ['Cindrop', 'Flarekin', 'Pyrothane'], blurb: 'Its flame burns brighter with every finished task.' },
  { id: 'magmite', type: 'magma', shape: 'blob', rarity: 'rare', names: ['Magmite', 'Crustor', 'Volcanox'], blurb: 'Slow, hot, and it never cools down once it gets going.' },
  { id: 'gloom', type: 'shade', shape: 'bird', rarity: 'rare', names: ['Gloomp', 'Duskwing', 'Nocturne'], blurb: 'Only comes out for people who work past dark.' },
  { id: 'wyrm', type: 'drake', shape: 'serpent', rarity: 'legend', names: ['Embryx', 'Wyverin', 'Aurorath'], blurb: 'A legend of the high road. Few have seen one; fewer have caught one.' },
]
export const family = (id: string) => FAMILIES.find((f) => f.id === id)
export const dexNo = (familyId: string, stage: number) => FAMILIES.findIndex((f) => f.id === familyId) * 3 + stage + 1
export const DEX_SIZE = FAMILIES.length * 3
export const EVOLVE_AT = [16, 32] // stage 2 at level 16, stage 3 at level 32

/** Which critters live along each stretch of the road (keyed by the last landmark you passed), with weights. */
export const HABITAT: Record<string, [string, number][]> = {
  village: [['sprout', 5], ['moth', 4], ['chirp', 4], ['pebble', 1]],
  woods: [['sprout', 4], ['moth', 4], ['chirp', 3], ['gloom', 1]],
  lake: [['puddle', 6], ['chirp', 3], ['sprout', 2], ['zap', 1]],
  mill: [['zap', 4], ['pebble', 3], ['sprout', 2], ['moth', 2]],
  mountains: [['pebble', 4], ['flurry', 4], ['chirp', 2], ['zap', 1]],
  desert: [['dune', 5], ['pebble', 3], ['zap', 2], ['cinder', 1]],
  lava: [['cinder', 5], ['magmite', 3], ['dune', 1], ['gloom', 1]],
  bridge: [['chirp', 4], ['gloom', 3], ['zap', 2], ['wyrm', 1]],
  castle: [['gloom', 3], ['flurry', 3], ['magmite', 2], ['wyrm', 1]],
  peak: [['flurry', 3], ['wyrm', 2], ['zap', 2], ['gloom', 2]],
}

export const ORBS = [
  { cost: 0, id: 'focus', name: 'Focus Orb', mult: 1, color: '#e5484d' },
  { cost: 40, id: 'great', name: 'Great Orb', mult: 1.6, color: '#3d8fe0' },
  { cost: 120, id: 'ultra', name: 'Ultra Orb', mult: 2.3, color: '#f2c230' },
] as const
export const orbFor = (cost: number) => ORBS.find((o) => o.cost === cost) ?? ORBS[0]
const BASE_CATCH: Record<Rarity, number> = { common: 0.45, uncommon: 0.32, rare: 0.2, legend: 0.08 }
export const MIN_ENCOUNTER_MIN = 10 // a session shorter than this does not stir the grass
export const FLEE_AFTER_MS = 3 * 86_400_000 // an encounter you never throw at runs off after three days
export const SHINY_ODDS = 1 / 64

export interface Encounter {
  id: string // the session id
  family: string; stage: number; level: number; shiny: boolean
  at: number // when it appeared (the session's end)
  place: string // landmark id of the stretch of road
  minutes: number // the session's focus minutes: longer focus = an easier catch
}

function pick(seed: string, table: [string, number][]) {
  const total = table.reduce((a, [, w]) => a + w, 0)
  let r = roll(seed) * total
  for (const [id, w] of table) { if (r < w) return id; r -= w }
  return table[0][0]
}

/** One wild encounter per finished focus session of 10+ minutes, decided by the session id. */
export function encounters(sessions: Session[]): Encounter[] {
  const out: Encounter[] = []
  let walked = 0
  for (const { session: s, minutes } of analyzeSessions(sessions).rows) {
    walked += minutes
    if (minutes < MIN_ENCOUNTER_MIN) continue
    const where = journeyAt(walked), place = where.lap > 1 ? 'peak' : where.at.id // after the Moon Gate, the high road's critters
    const leg = Math.min(LANDMARKS.findIndex((l) => l.id === place), 9)
    const fam = pick(`wild-kind:${s.id}`, HABITAT[place] ?? HABITAT.village)
    let level = 2 + leg * 3 + Math.floor(roll(`wild-lvl:${s.id}`) * 4)
    if (family(fam)?.rarity === 'legend') level = Math.max(level, 30)
    out.push({ id: s.id, family: fam, stage: stageAt(level), level, shiny: roll(`shiny:${s.id}`) < SHINY_ODDS, at: s.startedAt + s.durationMs, place, minutes })
  }
  return out
}

export const stageAt = (level: number) => (level >= EVOLVE_AT[1] ? 2 : level >= EVOLVE_AT[0] ? 1 : 0)
export const critterName = (familyId: string, stage: number) => family(familyId)?.names[stage] ?? familyId

/** The chance an orb holds. Longer focus sessions leave the critter drowsier (up to +40%); wearing it down in a
 *  battle first helps the most (down to 1% HP = 2.5x). */
export function catchChance(e: Pick<Encounter, 'family' | 'minutes' | 'shiny' | 'level'>, orbCost: number, hp = 100) {
  const f = family(e.family); if (!f) return 0
  const focus = 1 + Math.min(0.4, Math.max(0, (e.minutes - 25) / 75)), levelPenalty = Math.max(0.6, 1 - Math.max(0, e.level - 20) * 0.01)
  const worn = 1 + 1.5 * (1 - Math.max(1, Math.min(100, hp)) / 100)
  return Math.min(0.97, BASE_CATCH[f.rarity] * orbFor(orbCost).mult * focus * levelPenalty * (e.shiny ? 0.85 : 1) * worn)
}
export const throwHolds = (e: Encounter, orbCost: number, hp = 100) => roll(`catch:${e.id}`) < catchChance(e, orbCost, hp)
/** How many times the orb wobbles before the result (1-3; 3 wobbles and a click means caught). */
export const wobbles = (e: Encounter, orbCost: number, hp = 100) => (throwHolds(e, orbCost, hp) ? 3 : 1 + Math.floor(roll(`wobble:${e.id}`) * 2.99))

// ---- Wild battles: your lead fights first, then your hero throws. HP is a percentage (0-100).
export interface Move { name: string; type: CType | null; power: number; blurb: string }
const TYPE_MOVE: Record<CType, string> = {
  leaf: 'Vine Snap', bug: 'Silk Dust', sky: 'Gust Dive', tide: 'Bubble Jet', stone: 'Boulder Roll', spark: 'Static Fang',
  frost: 'Frost Nip', sand: 'Sand Lash', ember: 'Cinder Burst', magma: 'Lava Spit', shade: 'Moon Hex', drake: 'Aurora Breath',
}
export function movesOf(familyId: string): Move[] {
  const t = family(familyId)?.type
  return [{ name: 'Pounce', type: null, power: 0.6, blurb: 'A gentle hit: safe for wearing it down' }, ...(t ? [{ name: TYPE_MOVE[t], type: t, power: 1, blurb: `A strong ${TYPES[t].name} move` }] : [])]
}
export const typeMult = (atk: CType | null, defFamily: string) => {
  const d = family(defFamily)?.type
  return !atk || !d ? 1 : BEATS[atk].includes(d) ? 1.5 : BEATS[d].includes(atk) ? 0.67 : 1
}
/** HP% one move takes off, from the level gap, type and a fixed per-turn roll (same on every device). Your partner
 *  hits harder (`base` 30) than a wild critter (15), which is still drowsy from your focus session. */
export function damage(seed: string, atkLevel: number, defLevel: number, move: Pick<Move, 'type' | 'power'>, defFamily: string, base = 30) {
  const gap = Math.max(-0.5, Math.min(0.9, (atkLevel - defLevel) / 25))
  return Math.max(4, Math.round(base * (1 + gap) * move.power * typeMult(move.type, defFamily) * (0.85 + 0.3 * roll(seed))))
}
export const WILD_HIT = 15
/** The wild critter's reply: its own type move, or a plain hit. */
export const wildMove = (e: Encounter, turn: number): Move => movesOf(e.family)[roll(`wild-move:${e.id}:${turn}`) < 0.5 ? 0 : movesOf(e.family).length - 1]

export const STARTERS = ['sprout', 'cinder', 'puddle'] as const
export const STARTER_LEVEL = 5

export interface Critter extends Encounter {
  caughtAt: number; orb: string
  xpMinutes: number // focus minutes since the catch: what makes it grow
  baseLevel: number; level: number; stage: number
  nextLevelIn: number // focus minutes to the next level
}

/** Levels gained after the catch: 4 × d² focus minutes for d levels (11 levels ≈ 8 hours, 27 levels ≈ 49 hours). */
export const levelsFor = (minutes: number) => Math.floor(Math.sqrt(Math.max(0, minutes) / 4))
export const minutesForLevels = (d: number) => 4 * d * d

export interface Wilds {
  all: Encounter[]
  pending: Encounter[] // waiting for an orb, newest first
  fled: Encounter[]; missed: Encounter[] // ran off unthrown / broke free
  party: Critter[] // caught, in catch order
  lead: Critter | null
  seen: Set<string>; caught: Set<string> // dex entries `${family}:${stage}`
  badges: Gym[]
}

const live = (u: Unlock[]) => u.filter((x) => !x.deleted)

export function wildsOf(sessions: Session[], unlocks: Unlock[], now = Date.now()): Wilds {
  const all = encounters(sessions)
  const thrown = new Map(live(unlocks).filter((u) => u.id.startsWith('wild:')).map((u) => [u.id.slice(5), u]))
  const worn = new Map<string, number>()
  for (const u of live(unlocks)) if (u.id.startsWith('weak:')) { const i = u.id.lastIndexOf(':'), id = u.id.slice(5, i), hp = Number(u.id.slice(i + 1)); if (Number.isFinite(hp)) worn.set(id, Math.min(worn.get(id) ?? 100, hp)) }
  // focus minutes after each moment: cumulative sums by session end, so "minutes since the catch" is one lookup
  const rows = analyzeSessions(sessions).rows.map((r) => ({ end: r.session.startedAt + r.session.durationMs, m: r.minutes })).sort((a, b) => a.end - b.end)
  const after = (t: number) => rows.reduce((a, r) => (r.end > t ? a + r.m : a), 0)
  const pending: Encounter[] = [], fled: Encounter[] = [], missed: Encounter[] = [], party: Critter[] = []
  const seen = new Set<string>(), caught = new Set<string>()
  for (const e of all) {
    seen.add(`${e.family}:${e.stage}`)
    const u = thrown.get(e.id)
    if (!u) { (now - e.at > FLEE_AFTER_MS ? fled : pending).push(e); continue }
    if (!throwHolds(e, u.cost, worn.get(e.id))) { missed.push(e); continue }
    const xpMinutes = after(Math.max(u.updatedAt, e.at)), d = levelsFor(xpMinutes), level = Math.min(100, e.level + d)
    const c: Critter = { ...e, caughtAt: u.updatedAt, orb: orbFor(u.cost).id, xpMinutes, baseLevel: e.level, level, stage: Math.max(e.stage, stageAt(level)), nextLevelIn: Math.ceil(minutesForLevels(d + 1) - xpMinutes) }
    party.push(c)
    for (let st = 0; st <= c.stage; st++) { if (st >= e.stage) { seen.add(`${c.family}:${st}`); caught.add(`${c.family}:${st}`) } }
  }
  // your starter: a partner from the first day, growing with every focus minute since you picked it
  const st = live(unlocks).filter((u) => u.id.startsWith('starter:') && STARTERS.includes(u.id.slice(8) as never)).sort((a, b) => a.updatedAt - b.updatedAt)[0]
  if (st) {
    const fam = st.id.slice(8), xpMinutes = after(st.updatedAt), d = levelsFor(xpMinutes), level = Math.min(100, STARTER_LEVEL + d)
    const c: Critter = { id: 'starter', family: fam, stage: stageAt(level), level, shiny: false, at: st.updatedAt, place: 'village', minutes: 25, caughtAt: st.updatedAt, orb: 'focus', xpMinutes, baseLevel: STARTER_LEVEL, nextLevelIn: Math.ceil(minutesForLevels(d + 1) - xpMinutes) }
    party.push(c)
    for (let k = 0; k <= c.stage; k++) { seen.add(`${fam}:${k}`); caught.add(`${fam}:${k}`) }
  }
  party.sort((a, b) => a.caughtAt - b.caughtAt)
  const leads = live(unlocks).filter((u) => u.id.startsWith('lead:')).sort((a, b) => b.updatedAt - a.updatedAt)
  const lead = leads.map((u) => party.find((c) => c.id === u.id.slice(5))).find(Boolean) ?? party[0] ?? null
  const won = new Set(live(unlocks).filter((u) => u.id.startsWith('gym:')).map((u) => u.id.slice(4)))
  return { all, pending: pending.reverse(), fled, missed, party, lead, seen, caught, badges: GYMS.filter((g) => won.has(g.id)) }
}

// ---- Gyms: one in each town on the road. Beat the leader's critter with your lead to earn the badge and its purse.
export interface Gym { id: string; at: string; leader: string; title: string; type: CType; ace: string; level: number; badge: string; icon: string; gold: number; quote: string }
export const GYMS: Gym[] = [
  { id: 'woods', at: 'woods', leader: 'Fern', title: 'the Quiet Gardener', type: 'leaf', ace: 'sprout', level: 8, badge: 'Sprout Badge', icon: '🌱', gold: 300, quote: 'Roots grow when nobody is watching.' },
  { id: 'lake', at: 'lake', leader: 'Marlo', title: 'the Patient Angler', type: 'tide', ace: 'puddle', level: 12, badge: 'Ripple Badge', icon: '💧', gold: 500, quote: 'Sit still. The big ones come.' },
  { id: 'mill', at: 'mill', leader: 'Volta', title: 'the Millwright', type: 'spark', ace: 'zap', level: 16, badge: 'Gear Badge', icon: '⚙️', gold: 700, quote: 'Small turns, all day, every day.' },
  { id: 'mountains', at: 'mountains', leader: 'Brannoc', title: 'the Mountain Hermit', type: 'stone', ace: 'pebble', level: 20, badge: 'Summit Badge', icon: '⛰️', gold: 900, quote: 'One step. Then the next one.' },
  { id: 'desert', at: 'desert', leader: 'Sahra', title: 'the Mirage Breaker', type: 'sand', ace: 'dune', level: 24, badge: 'Mirage Badge', icon: '🏜️', gold: 1100, quote: 'Tomorrow is a trick of the light.' },
  { id: 'lava', at: 'lava', leader: 'Ignis', title: 'the Forge Keeper', type: 'ember', ace: 'cinder', level: 28, badge: 'Ember Badge', icon: '🔥', gold: 1300, quote: 'Heat is just effort that refused to cool.' },
  { id: 'bridge', at: 'bridge', leader: 'Nyx', title: 'the Night Walker', type: 'shade', ace: 'gloom', level: 32, badge: 'Dusk Badge', icon: '🌙', gold: 1500, quote: 'The road is quiet at night. Perfect.' },
  { id: 'castle', at: 'castle', leader: 'Queen Aurelia', title: 'of Cloudspire', type: 'drake', ace: 'wyrm', level: 38, badge: 'Crown Badge', icon: '👑', gold: 2000, quote: 'Only finishers may pass.' },
]
export const gymLevel = (g: Gym) => g.level
/** Your lead's effective level against a gym: a type advantage counts as +6 levels, a disadvantage as -6. */
export function fightPower(lead: Pick<Critter, 'family' | 'level'>, gym: Gym) {
  const t = family(lead.family)?.type
  return lead.level + (t && BEATS[t].includes(gym.type) ? 6 : 0) - (t && BEATS[gym.type].includes(t) ? 6 : 0)
}
/** Why the gym cannot be challenged yet (null = you can, and you will win). */
export function gymBlock(gym: Gym, lead: Critter | null, focusMinutes: number, won: Gym[]): string | null {
  const town = LANDMARKS.find((l) => l.id === gym.at)!
  if (won.some((g) => g.id === gym.id)) return 'Badge already earned'
  if (focusMinutes < town.m) return `Reach ${town.name} first`
  const i = GYMS.indexOf(gym); if (i > 0 && !won.some((g) => g.id === GYMS[i - 1].id)) return `Earn the ${GYMS[i - 1].badge} first`
  if (!lead) return 'Catch a critter first'
  const p = fightPower(lead, gym)
  if (p < gym.level) return `Your lead is too weak (power ${p}, needs ${gym.level})`
  return null
}
export const badgeGold = (unlocks: Unlock[]) => { const won = new Set(live(unlocks).filter((u) => u.id.startsWith('gym:')).map((u) => u.id.slice(4))); return GYMS.filter((g) => won.has(g.id)).reduce((a, g) => a + g.gold, 0) }
