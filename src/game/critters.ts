// Wild critters: a monster-collecting layer on top of the Long Road. Every finished focus session stirs the tall grass where
// your hero is standing, and a wild critter appears. Throw an orb to catch it; caught critters grow with every focused
// minute after the catch, evolve at level 16 and 32, and your lead critter can challenge the gym of each town on the road.
//
// Like everything else, it is DERIVED: which critter appears, how strong it is, whether it is shiny and whether your orb
// holds are all a hash of the session id. The only things stored are your own actions, as unlock records:
//   wild:<sessionId>   an orb thrown at that encounter; the cost says which orb (0 / 40 / 120 gold)
//   lead:<sessionId>   the critter you made your lead (the newest record wins)
//   weak:<sessionId>:<hp>[:z]  your lead wore the wild critter down to <hp>% before the throw (a weaker critter is easier to catch; :z = it was drowsy too)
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
  // added later: always append, never reorder, since a family's place in this list is its Critterdex number
  { id: 'moss', type: 'leaf', shape: 'beast', rarity: 'common', names: ['Mossling', 'Fernback', 'Grovehorn'], blurb: 'Carries a little garden on its back. The crystals grow during long, quiet focus.' },
  { id: 'kelp', type: 'tide', shape: 'fish', rarity: 'uncommon', names: ['Kelpip', 'Kelpaladin', 'Abyssteed'], blurb: 'A tiny seahorse with a knight\'s heart. Guards whatever you are working on.' },
  { id: 'mammoth', type: 'frost', shape: 'beast', rarity: 'common', names: ['Woollet', 'Tundrusk', 'Glaciodon'], blurb: 'Never in a hurry, never stopped. One steady step at a time.' },
  { id: 'inkcat', type: 'shade', shape: 'beast', rarity: 'rare', names: ['Inkit', 'Inkstalker', 'Umbraclaw'], blurb: 'Leaves inky paw prints on unfinished to-do lists.' },
]
export const family = (id: string) => FAMILIES.find((f) => f.id === id)
export const dexNo = (familyId: string, stage: number) => FAMILIES.findIndex((f) => f.id === familyId) * 3 + stage + 1
export const DEX_SIZE = FAMILIES.length * 3
export const EVOLVE_AT = [16, 32] // stage 2 at level 16, stage 3 at level 32

/** Which critters lived along each stretch of the road before the new families arrived. Kept unchanged: an encounter
 * is re-derived from its session every time, so editing this table would turn critters you already caught into others. */
export const HABITAT_V1: Record<string, [string, number][]> = {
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
/** Since HABITAT_FROM, the road's critters with the new families mixed in (keyed by the last landmark you passed), with weights. */
export const HABITAT: Record<string, [string, number][]> = {
  village: [['sprout', 5], ['moth', 4], ['chirp', 4], ['pebble', 1], ['moss', 3]],
  woods: [['sprout', 4], ['moth', 4], ['chirp', 3], ['gloom', 1], ['moss', 3], ['inkcat', 1]],
  lake: [['puddle', 6], ['chirp', 3], ['sprout', 2], ['zap', 1], ['kelp', 4]],
  mill: [['zap', 4], ['pebble', 3], ['sprout', 2], ['moth', 2]],
  mountains: [['pebble', 4], ['flurry', 4], ['chirp', 2], ['zap', 1], ['mammoth', 3]],
  desert: [['dune', 5], ['pebble', 3], ['zap', 2], ['cinder', 1]],
  lava: [['cinder', 5], ['magmite', 3], ['dune', 1], ['gloom', 1]],
  bridge: [['chirp', 4], ['gloom', 3], ['zap', 2], ['wyrm', 1], ['kelp', 2]],
  castle: [['gloom', 3], ['flurry', 3], ['magmite', 2], ['wyrm', 1], ['inkcat', 2]],
  peak: [['flurry', 3], ['wyrm', 2], ['zap', 2], ['gloom', 2], ['mammoth', 2], ['inkcat', 2]],
}
/** Sessions that start from this moment on roll on HABITAT; older ones keep rolling on HABITAT_V1. */
export const HABITAT_FROM = Date.UTC(2026, 11, 12, 18, 35) // the moment the new families arrived: sessions already finished keep their critters
export const habitatFor = (startedAt: number) => (startedAt >= HABITAT_FROM ? HABITAT : HABITAT_V1)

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
    const table = habitatFor(s.startedAt), fam = pick(`wild-kind:${s.id}`, table[place] ?? table.village)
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
export function catchChance(e: Pick<Encounter, 'family' | 'minutes' | 'shiny' | 'level'>, orbCost: number, hp = 100, drowsy = false) {
  const f = family(e.family); if (!f) return 0
  const focus = 1 + Math.min(0.4, Math.max(0, (e.minutes - 25) / 75)), levelPenalty = Math.max(0.6, 1 - Math.max(0, e.level - 20) * 0.01)
  const worn = 1 + 1.5 * (1 - Math.max(1, Math.min(100, hp)) / 100)
  return Math.min(0.97, BASE_CATCH[f.rarity] * orbFor(orbCost).mult * focus * levelPenalty * (e.shiny ? 0.85 : 1) * worn * (drowsy ? DROWSY_CATCH : 1))
}
export const throwHolds = (e: Encounter, orbCost: number, hp = 100, drowsy = false) => roll(`catch:${e.id}`) < catchChance(e, orbCost, hp, drowsy)
/** How many times the orb wobbles before the result (1-3; 3 wobbles and a click means caught). */
export const wobbles = (e: Encounter, orbCost: number, hp = 100, drowsy = false) => (throwHolds(e, orbCost, hp, drowsy) ? 3 : 1 + Math.floor(roll(`wobble:${e.id}`) * 2.99))

// ---- Moves. Every critter learns new moves as it levels up (from your focus minutes) and fights with up to four.
//   moves:<critterId>:<a>,<b>,<c>,<d>   the four moves you picked for it (the newest record wins)
export type Effect = 'hit' | 'drain' | 'heal' | 'lull' | 'guard' | 'weaken'
export interface Move { id: string; name: string; type: CType | null; power: number; acc: number; effect: Effect; blurb: string }
export const EFFECT_INFO: Record<Effect, { icon: string; label: string }> = {
  hit: { icon: '⚔️', label: 'Attack' }, drain: { icon: '🩸', label: 'Drains HP' }, heal: { icon: '💚', label: 'Heals' },
  lull: { icon: '💤', label: 'Makes it drowsy' }, guard: { icon: '🛡️', label: 'Blocks a hit' }, weaken: { icon: '😤', label: 'Lowers its attack' },
}
const M = (id: string, name: string, type: CType | null, power: number, effect: Effect, blurb: string, acc = 1): Move => ({ id, name, type, power, acc, effect, blurb })
const MOVE_LIST: Move[] = [
  // anyone can learn these
  M('pounce', 'Pounce', null, 0.6, 'hit', 'A gentle hop-and-bonk. Safe for wearing it down.'),
  M('wind', 'Second Wind', null, 0, 'heal', 'Catches its breath: heals 35% HP.'),
  M('stare', 'Stare Down', null, 0, 'weaken', 'A fierce look. Its attacks get 30% weaker.'),
  M('hum', 'Sleepy Hum', null, 0, 'lull', 'A soft tune: it gets drowsy, may doze off, and is easier to catch.', 0.85),
  // four per type: a starter move, a signature move, a trick and a finisher (strong, but it can miss)
  M('seed', 'Seed Pelt', 'leaf', 0.75, 'hit', 'A spray of hard seeds.'), M('vine', 'Vine Snap', 'leaf', 1, 'hit', 'A whip of green vines.'),
  M('sap', 'Sap Drain', 'leaf', 0.7, 'drain', 'Sips its energy and heals by half the damage.'), M('thorn', 'Thorn Storm', 'leaf', 1.4, 'hit', 'A whirl of thorns.', 0.8),
  M('nip', 'Bug Nip', 'bug', 0.75, 'hit', 'A tiny, quick bite.'), M('silk', 'Silk Dust', 'bug', 1, 'hit', 'Shimmering dust that stings.'),
  M('pollen', 'Pollen Haze', 'bug', 0, 'lull', 'Sweet pollen that makes it sleepy.', 0.9), M('swarm', 'Swarm Rush', 'bug', 1.4, 'hit', 'A buzzing charge.', 0.8),
  M('peck', 'Peck', 'sky', 0.75, 'hit', 'Quick jabs with the beak.'), M('gust', 'Gust Dive', 'sky', 1, 'hit', 'Dives out of a gust of wind.'),
  M('tailwind', 'Tailwind', 'sky', 0, 'guard', 'Rides the wind out of the way of the next hit.'), M('lance', 'Sky Lance', 'sky', 1.4, 'hit', 'Falls from the clouds like a spear.', 0.8),
  M('splash', 'Splash Jab', 'tide', 0.75, 'hit', 'A sharp jet of water.'), M('bubble', 'Bubble Jet', 'tide', 1, 'hit', 'A stream of popping bubbles.'),
  M('mist', 'Healing Mist', 'tide', 0, 'heal', 'A cool mist: heals 35% HP.'), M('tidal', 'Tidal Crash', 'tide', 1.4, 'hit', 'A wave crashes down.', 0.8),
  M('toss', 'Pebble Toss', 'stone', 0.75, 'hit', 'Flicks a stone.'), M('boulder', 'Boulder Roll', 'stone', 1, 'hit', 'Curls up and rolls in.'),
  M('shell', 'Iron Shell', 'stone', 0, 'guard', 'Hardens up: the next hit barely scratches.'), M('slide', 'Rockslide', 'stone', 1.4, 'hit', 'Brings the hillside down.', 0.8),
  M('sparknip', 'Spark Nip', 'spark', 0.75, 'hit', 'A crackling little bite.'), M('fang', 'Static Fang', 'spark', 1, 'hit', 'Fangs full of static.'),
  M('field', 'Static Field', 'spark', 0, 'weaken', 'Frizzes its fur: its attacks get 30% weaker.'), M('dash', 'Thunder Dash', 'spark', 1.4, 'hit', 'A lightning-fast tackle.', 0.8),
  M('flick', 'Snow Flick', 'frost', 0.75, 'hit', 'A face full of snow.'), M('frostnip', 'Frost Nip', 'frost', 1, 'hit', 'A freezing bite.'),
  M('chill', 'Chill Lullaby', 'frost', 0, 'lull', 'A cold, slow song: it gets drowsy.', 0.9), M('hail', 'Hailstorm', 'frost', 1.4, 'hit', 'Ice falls from the sky.', 0.8),
  M('sandflick', 'Sand Flick', 'sand', 0.75, 'hit', 'Kicks up sand.'), M('lash', 'Sand Lash', 'sand', 1, 'hit', 'A tail whip of sand.'),
  M('dust', 'Dust Cloud', 'sand', 0, 'weaken', 'Blinding dust: its attacks get 30% weaker.'), M('quake', 'Dune Quake', 'sand', 1.4, 'hit', 'The dunes shake.', 0.8),
  M('embernip', 'Ember Nip', 'ember', 0.75, 'hit', 'A warm, sparky bite.'), M('cinder', 'Cinder Burst', 'ember', 1, 'hit', 'A burst of glowing cinders.'),
  M('glow', 'Warm Glow', 'ember', 0, 'heal', 'A cosy glow: heals 35% HP.'), M('blaze', 'Blaze Charge', 'ember', 1.4, 'hit', 'Charges in wrapped in fire.', 0.8),
  M('ash', 'Ash Puff', 'magma', 0.75, 'hit', 'A cough of hot ash.'), M('lava', 'Lava Spit', 'magma', 1, 'hit', 'A glob of lava.'),
  M('crust', 'Magma Crust', 'magma', 0, 'guard', 'Hides in a cooling crust.'), M('erupt', 'Eruption', 'magma', 1.4, 'hit', 'Everything blows at once.', 0.8),
  M('nightpeck', 'Night Peck', 'shade', 0.75, 'hit', 'A peck out of the dark.'), M('hex', 'Moon Hex', 'shade', 1, 'hit', 'A curse of moonlight.'),
  M('dream', 'Dream Mist', 'shade', 0.5, 'drain', 'Feeds on its dreams and heals by half the damage.'), M('eclipse', 'Eclipse', 'shade', 1.4, 'hit', 'Swallows the light.', 0.8),
  M('claw', 'Claw Swipe', 'drake', 0.75, 'hit', 'Sharp young claws.'), M('aurora', 'Aurora Breath', 'drake', 1, 'hit', 'Breathes the northern lights.'),
  M('scale', 'Scale Guard', 'drake', 0, 'guard', 'Shields itself with its scales.'), M('roar', 'Star Roar', 'drake', 1.4, 'hit', 'A roar that shakes the stars.', 0.8),
]
export const MOVES: Record<string, Move> = Object.fromEntries(MOVE_LIST.map((m) => [m.id, m]))
const TYPE_MOVES: Record<CType, string[]> = {
  leaf: ['seed', 'vine', 'sap', 'thorn'], bug: ['nip', 'silk', 'pollen', 'swarm'], sky: ['peck', 'gust', 'tailwind', 'lance'], tide: ['splash', 'bubble', 'mist', 'tidal'],
  stone: ['toss', 'boulder', 'shell', 'slide'], spark: ['sparknip', 'fang', 'field', 'dash'], frost: ['flick', 'frostnip', 'chill', 'hail'], sand: ['sandflick', 'lash', 'dust', 'quake'],
  ember: ['embernip', 'cinder', 'glow', 'blaze'], magma: ['ash', 'lava', 'crust', 'erupt'], shade: ['nightpeck', 'hex', 'dream', 'eclipse'], drake: ['claw', 'aurora', 'scale', 'roar'],
}
/** The level each move is learned at, for a family. Its own type's moves at 1, 10, 18 and 28; the shared ones at 1, 7, 14 and 24. */
export function learnset(familyId: string): { level: number; move: Move }[] {
  const t = family(familyId)?.type; if (!t) return []
  const own = TYPE_MOVES[t].map((id, i) => ({ level: [1, 10, 18, 28][i], move: MOVES[id] }))
  const shared = ['pounce', 'wind', 'stare', 'hum'].map((id, i) => ({ level: [1, 7, 14, 24][i], move: MOVES[id] }))
  return [...shared, ...own].sort((a, b) => a.level - b.level || (a.move.type ? 1 : -1))
}
export const learnedMoves = (familyId: string, level: number) => learnset(familyId).filter((l) => l.level <= level).map((l) => l.move.id)
export const MAX_MOVES = 4
/** The moves a critter fights with: your pick (topped up with its newest moves if fewer than four), else its four newest. */
export function activeMoves(familyId: string, level: number, picked?: string[]): string[] {
  const known = learnedMoves(familyId, level)
  if (!picked) return known.slice(-MAX_MOVES)
  const out = picked.filter((id, i) => known.includes(id) && picked.indexOf(id) === i).slice(0, MAX_MOVES)
  for (const id of [...known].reverse()) if (out.length < MAX_MOVES && !out.includes(id)) out.push(id)
  return out
}
export const movesOf = (familyId: string, level = 1, picked?: string[]): Move[] => activeMoves(familyId, level, picked).map((id) => MOVES[id])

// ---- Wild battles: your lead fights first, then your hero throws. HP is a percentage (0-100).
export const typeMult = (atk: CType | null, defFamily: string) => {
  const d = family(defFamily)?.type
  return !atk || !d ? 1 : BEATS[atk].includes(d) ? 1.5 : BEATS[d].includes(atk) ? 0.67 : 1
}
/** HP% one move takes off, from the level gap, type and a fixed per-turn roll (same on every device). Your partner
 *  hits harder (`base` 30) than a wild critter (15), which is still drowsy from your focus session. */
export function damage(seed: string, atkLevel: number, defLevel: number, move: Pick<Move, 'type' | 'power'>, defFamily: string, base = 30) {
  if (move.power <= 0) return 0
  const gap = Math.max(-0.5, Math.min(0.9, (atkLevel - defLevel) / 25))
  return Math.max(4, Math.round(base * (1 + gap) * move.power * typeMult(move.type, defFamily) * (0.85 + 0.3 * roll(seed))))
}
/** Does this use of the move land? Strong finishers can miss. */
export const moveHits = (seed: string, m: Move) => m.acc >= 1 || roll(seed) < m.acc
export const DROWSY_CATCH = 1.3

export const STARTERS = ['sprout', 'cinder', 'puddle'] as const
export const STARTER_LEVEL = 5

export interface Critter extends Encounter {
  caughtAt: number; orb: string
  xpMinutes: number // focus minutes since the catch: what makes it grow
  baseLevel: number; level: number; stage: number
  nextLevelIn: number // focus minutes to the next level
  moves: string[] // the (up to) four moves it fights with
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
  const worn = new Map<string, { hp: number; drowsy: boolean }>()
  for (const u of live(unlocks)) if (u.id.startsWith('weak:')) {
    const parts = u.id.slice(5).split(':'), drowsy = parts[parts.length - 1] === 'z'; if (drowsy) parts.pop()
    const hp = Number(parts.pop()), id = parts.join(':')
    if (id && Number.isFinite(hp)) { const was = worn.get(id); worn.set(id, { hp: Math.min(was?.hp ?? 100, hp), drowsy: drowsy || !!was?.drowsy }) }
  }
  const picks = new Map<string, string[]>() // moves:<critterId>:<a,b,c,d>, the newest wins
  for (const u of live(unlocks).filter((x) => x.id.startsWith('moves:')).sort((x, y) => x.updatedAt - y.updatedAt)) { const i = u.id.lastIndexOf(':'); picks.set(u.id.slice(6, i), u.id.slice(i + 1).split(',').filter(Boolean)) }
  // focus minutes after each moment: cumulative sums by session end, so "minutes since the catch" is one lookup
  const rows = analyzeSessions(sessions).rows.map((r) => ({ end: r.session.startedAt + r.session.durationMs, m: r.minutes })).sort((a, b) => a.end - b.end)
  const after = (t: number) => rows.reduce((a, r) => (r.end > t ? a + r.m : a), 0)
  const pending: Encounter[] = [], fled: Encounter[] = [], missed: Encounter[] = [], party: Critter[] = []
  const seen = new Set<string>(), caught = new Set<string>()
  for (const e of all) {
    seen.add(`${e.family}:${e.stage}`)
    const u = thrown.get(e.id)
    if (!u) { (now - e.at > FLEE_AFTER_MS ? fled : pending).push(e); continue }
    if (!throwHolds(e, u.cost, worn.get(e.id)?.hp, worn.get(e.id)?.drowsy)) { missed.push(e); continue }
    const xpMinutes = after(Math.max(u.updatedAt, e.at)), d = levelsFor(xpMinutes), level = Math.min(100, e.level + d)
    const c: Critter = { ...e, caughtAt: u.updatedAt, orb: orbFor(u.cost).id, xpMinutes, baseLevel: e.level, level, stage: Math.max(e.stage, stageAt(level)), nextLevelIn: Math.ceil(minutesForLevels(d + 1) - xpMinutes), moves: activeMoves(e.family, level, picks.get(e.id)) }
    party.push(c)
    for (let st = 0; st <= c.stage; st++) { if (st >= e.stage) { seen.add(`${c.family}:${st}`); caught.add(`${c.family}:${st}`) } }
  }
  // your starter: a partner from the first day, growing with every focus minute since you picked it
  const st = live(unlocks).filter((u) => u.id.startsWith('starter:') && STARTERS.includes(u.id.slice(8) as never)).sort((a, b) => a.updatedAt - b.updatedAt)[0]
  if (st) {
    const fam = st.id.slice(8), xpMinutes = after(st.updatedAt), d = levelsFor(xpMinutes), level = Math.min(100, STARTER_LEVEL + d)
    const c: Critter = { id: 'starter', family: fam, stage: stageAt(level), level, shiny: false, at: st.updatedAt, place: 'village', minutes: 25, caughtAt: st.updatedAt, orb: 'focus', xpMinutes, baseLevel: STARTER_LEVEL, nextLevelIn: Math.ceil(minutesForLevels(d + 1) - xpMinutes), moves: activeMoves(fam, level, picks.get('starter')) }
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
