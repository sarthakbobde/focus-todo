// The Long Road: every focused minute is a step along a map of the world. Pure: minutes in, position and story out.
// Your position is derived from the same focus minutes as gold, so it is retroactive, the same on every device,
// and needs nothing stored.

export interface Landmark { id: string; name: string; m: number; x: number; y: number; icon: string; lore: string; gold: number }

export interface Relic { name: string; icon: string; blurb: string; bonus: { strength?: number; focus?: number; resolve?: number } }

/** A relic for each landmark: found the first time you arrive, kept forever, and it makes the hero stronger. */
export const RELICS: Record<string, Relic> = {
  woods: { name: 'Whisper Charm', icon: '🍃', blurb: 'A leaf that hums when distraction is near.', bonus: { focus: 1 } },
  lake: { name: "Fisherman's Float", icon: '🎣', blurb: 'It bobs, and waits, and never gives up.', bonus: { resolve: 2 } },
  mill: { name: 'Millstone Gauntlets', icon: '🧤', blurb: 'Heavy, slow, unstoppable.', bonus: { strength: 2 } },
  mountains: { name: 'Cloak of the Peaks', icon: '🧣', blurb: 'Woven from mist above the clouds.', bonus: { resolve: 3 } },
  desert: { name: 'Mirage Lens', icon: '🔍', blurb: 'Shows tomorrow for what it is: today, later.', bonus: { focus: 3 } },
  lava: { name: 'Ember Heart', icon: '❤️‍🔥', blurb: 'Still warm. It beats faster when you start.', bonus: { strength: 4 } },
  bridge: { name: 'Plank of Names', icon: '🪵', blurb: 'Your name, carved into the bridge that held.', bonus: { resolve: 4, strength: 1 } },
  castle: { name: 'Royal Seal', icon: '👑', blurb: 'The king of Cloudspire owes you one.', bonus: { focus: 4, resolve: 1 } },
  peak: { name: 'Fallen Star', icon: '🌟', blurb: 'Warm, bright, and exactly like a finished project.', bonus: { strength: 5, focus: 2 } },
  gate: { name: 'Moon Key', icon: '🗝️', blurb: 'Opens the silver road. Legends only.', bonus: { strength: 5, focus: 5, resolve: 5 } },
}

/** Where the story stops, and how many focus minutes from home each one is. */
export const LANDMARKS: Landmark[] = [
  { id: 'village', name: 'Hearthwick Village', m: 0, x: 135, y: 560, icon: '🏡', lore: 'Every journey starts at home. You sharpen your wooden sword, tie your red headband, and step onto the road.', gold: 0 },
  { id: 'woods', name: 'Whispering Woods', m: 60, x: 250, y: 505, icon: '🌲', lore: '"Check your phone… just for a second…" whisper the trees. You keep walking, and the whispers fade behind you.', gold: 100 },
  { id: 'lake', name: 'Mirror Lake', m: 180, x: 420, y: 560, icon: '🎣', lore: 'An old fisherman nods at you. "Deep work is like fishing. Sit still long enough and the big ones come."', gold: 200 },
  { id: 'mill', name: 'The Old Mill', m: 360, x: 600, y: 500, icon: '🌾', lore: 'The great wheel turns slowly, but it never stops. The miller says the secret is just that: never stop.', gold: 300 },
  { id: 'mountains', name: 'Misty Peaks', m: 600, x: 830, y: 430, icon: '🏔️', lore: 'Steep, cold, and covered in cloud. You climb one minute at a time, and above the mist the whole road lies below you.', gold: 400 },
  { id: 'desert', name: 'Dunes of Delay', m: 900, x: 640, y: 330, icon: '🌵', lore: 'Mirages of "tomorrow" shimmer on every dune. Travellers who chase them wander for years. You walk straight through.', gold: 500 },
  { id: 'lava', name: 'Emberfall Rift', m: 1300, x: 360, y: 330, icon: '🌋', lore: 'The ground glows and cracks. The fire slimes hiss, then step aside: your resolve burns hotter than their lava.', gold: 650 },
  { id: 'bridge', name: 'The Sky Bridge', m: 1800, x: 150, y: 220, icon: '🌉', lore: 'A bridge built from every session you did not give up on. Each plank creaks your name. It holds.', gold: 800 },
  { id: 'castle', name: 'Cloudspire Castle', m: 2500, x: 380, y: 110, icon: '🏰', lore: 'The guards salute as you pass. Word of a hero who finishes what they start has reached even the clouds.', gold: 1000 },
  { id: 'peak', name: 'Starfall Summit', m: 3500, x: 650, y: 140, icon: '⭐', lore: 'Stars fall like sparks from a forge. You catch one. It is warm, and it feels exactly like a finished project.', gold: 1500 },
  { id: 'gate', name: 'The Moon Gate', m: 5000, x: 890, y: 70, icon: '🌙', lore: 'The gate opens onto the same road, now silver under the moon. Legends walk it twice. Off you go again.', gold: 3000 },
]
export const ROAD_LENGTH = LANDMARKS[LANDMARKS.length - 1].m

// The road between landmarks bends; these are the bends, in order (landmarks marked by their id).
const ROUTE: (string | [number, number])[] = [
  'village', [178, 594], [205, 542], 'woods', [312, 498], [360, 584], 'lake', [500, 595], [540, 520], 'mill', [700, 522], [785, 488], 'mountains',
  [800, 372], [720, 350], 'desert', [540, 298], [452, 362], 'lava', [262, 300], [190, 282], 'bridge', [222, 152], [300, 128], 'castle',
  [480, 88], [560, 172], 'peak', [742, 100], [820, 122], 'gate',
]

export interface Waypoint { x: number; y: number; m: number; landmark?: Landmark }

/** Every point of the road with the minute it is reached; bends get minutes in proportion to the distance walked. */
export const WAYPOINTS: Waypoint[] = (() => {
  const pts: { x: number; y: number; landmark?: Landmark }[] = ROUTE.map((r) => {
    if (typeof r !== 'string') return { x: r[0], y: r[1] }
    const l = LANDMARKS.find((x) => x.id === r)!; return { x: l.x, y: l.y, landmark: l }
  })
  const out: Waypoint[] = []
  let i = 0
  while (i < pts.length - 1) {
    let j = i + 1; while (!pts[j].landmark) j++ // the next landmark
    const len: number[] = [0]
    for (let k = i + 1; k <= j; k++) len.push(len[len.length - 1] + Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y))
    const a = pts[i].landmark!.m, b = pts[j].landmark!.m, total = len[len.length - 1]
    for (let k = i; k < j; k++) out.push({ x: pts[k].x, y: pts[k].y, m: a + ((b - a) * len[k - i]) / total, landmark: pts[k].landmark })
    i = j
  }
  const last = pts[pts.length - 1]; out.push({ x: last.x, y: last.y, m: last.landmark!.m, landmark: last.landmark })
  return out
})()

export interface JourneyState {
  minutes: number; lap: number; onLap: number // onLap: minutes into the current lap
  x: number; y: number
  reached: Landmark[]; at: Landmark; next: Landmark | null; toNext: number; legPct: number
}

/** Where you are after `minutes` of focus. After the Moon Gate the road starts again (lap 2, 3, …). */
export function journeyAt(minutes: number): JourneyState {
  const m = Math.max(0, minutes), lap = Math.floor(m / ROAD_LENGTH) + 1, onLap = m % ROAD_LENGTH
  let k = 0; while (k < WAYPOINTS.length - 2 && WAYPOINTS[k + 1].m <= onLap) k++
  const p = WAYPOINTS[k], q = WAYPOINTS[k + 1], t = q.m > p.m ? Math.min(1, (onLap - p.m) / (q.m - p.m)) : 0
  const reached = LANDMARKS.filter((l) => l.m <= onLap)
  const at = reached[reached.length - 1], next = LANDMARKS.find((l) => l.m > onLap) ?? null
  return {
    minutes: m, lap, onLap, x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, reached, at, next,
    toNext: next ? Math.ceil(next.m - onLap) : 0, legPct: next ? ((onLap - at.m) / (next.m - at.m)) * 100 : 100,
  }
}

/** The road walked from `from` to `to` minutes (within one lap), as points to draw. */
export function trail(from: number, to: number): [number, number][] {
  const a = Math.max(0, Math.min(from, to)), b = Math.max(a, to)
  const pts: [number, number][] = []
  const s = journeyAt(a); pts.push([s.x, s.y])
  for (const w of WAYPOINTS) if (w.m > a && w.m < b) pts.push([w.x, w.y])
  const e = journeyAt(b); pts.push([e.x, e.y])
  return pts
}

/** Landmarks reached while walking from `from` to `to` minutes: the chapters a visit unlocks. */
export const newlyReached = (from: number, to: number): Landmark[] => {
  if (to <= from) return []
  const out: Landmark[] = []
  for (let lap = Math.floor(from / ROAD_LENGTH); lap * ROAD_LENGTH <= to; lap++) {
    for (const l of LANDMARKS) { const at = lap * ROAD_LENGTH + l.m; if (at > from && at <= to && !(l.m === 0 && lap === 0)) out.push(l) }
  }
  return out
}

/** Gold for every landmark you have ever arrived at, on every lap: a bounty paid by the town when you walk in.
 *  Pure, like the rest: total focus minutes in, gold out. */
/** The pack each landmark gives (every lap): eggs and potions (null = a random kind) and treats for the pet stable. */
export interface Loot { eggs: (string | null)[]; potions: (string | null)[]; treats: number }
export const LOOT: Record<string, Loot> = {
  woods: { eggs: [null], potions: [null], treats: 2 },
  lake: { eggs: [null], potions: [null, null], treats: 3 },
  mill: { eggs: [null, null], potions: [null, null], treats: 3 },
  mountains: { eggs: ['owl'], potions: ['frost', null], treats: 4 },
  desert: { eggs: ['fox', null], potions: ['sand', null], treats: 4 },
  lava: { eggs: ['dragon'], potions: ['ruby'], treats: 5 },
  bridge: { eggs: [null, null], potions: ['shadow', null], treats: 5 },
  castle: { eggs: [null, null], potions: ['golden'], treats: 6 },
  peak: { eggs: ['dragon', null], potions: ['golden', 'shadow'], treats: 8 },
  gate: { eggs: ['dragon', 'dragon'], potions: ['golden', 'golden'], treats: 10 },
}

/** Every landmark arrival (lap-aware) when total minutes go from `from` to `to`, with the lap number. */
export function arrivals(from: number, to: number): { landmark: Landmark; lap: number }[] {
  const out: { landmark: Landmark; lap: number }[] = []
  if (to <= from) return out
  for (let lap = Math.floor(from / ROAD_LENGTH); lap * ROAD_LENGTH <= to; lap++)
    for (const l of LANDMARKS) { if (l.m === 0) continue; const at = lap * ROAD_LENGTH + l.m; if (at > from && at <= to) out.push({ landmark: l, lap: lap + 1 }) }
  return out
}

export function journeyGold(minutes: number): number { // the same number is also paid as XP (journeyXp)
  const m = Math.max(0, minutes), laps = Math.floor(m / ROAD_LENGTH), onLap = m % ROAD_LENGTH
  const perLap = LANDMARKS.reduce((a, l) => a + l.gold, 0)
  return laps * perLap + LANDMARKS.filter((l) => l.m > 0 && l.m <= onLap).reduce((a, l) => a + l.gold, 0)
}
export const journeyXp = journeyGold

/** Relics found so far (each landmark once, on the first lap that reaches it) and their summed stat bonus. */
export function relicsFound(minutes: number) {
  const m = Math.max(0, minutes), found = LANDMARKS.filter((l) => RELICS[l.id] && (m >= ROAD_LENGTH || l.m <= m)).map((l) => ({ landmark: l, ...RELICS[l.id] }))
  const bonus = { strength: 0, focus: 0, resolve: 0 }
  for (const r of found) { bonus.strength += r.bonus.strength ?? 0; bonus.focus += r.bonus.focus ?? 0; bonus.resolve += r.bonus.resolve ?? 0 }
  return { found, bonus }
}

const STAT_LABEL = { strength: 'Strength', focus: 'Focus', resolve: 'Resolve' } as const
export const relicBonusText = (r: Relic) => Object.entries(r.bonus).map(([k, v]) => `+${v} ${STAT_LABEL[k as keyof typeof STAT_LABEL]}`).join(', ')
