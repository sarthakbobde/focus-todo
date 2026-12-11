// The critter battle engine: pure rules, no UI. `act(state, action)` returns the next state and the events to show
// ("X used Y!", "It missed!", "Z fainted!"). Every roll is seeded by the battle's seed + turn number, so the same
// choices always play out the same way: on any device, in tests, after a reload. The screens only animate events.
import { roll } from './pets'
import { MOVES, damage, moveHits, typeMult, type Move } from './critters'

export interface Fighter { family: string; stage: number; level: number; shiny: boolean; moves: string[]; hp: number } // hp: 0-100 (%)
export interface Side {
  team: Fighter[]; active: number
  drowsy: boolean; guard: boolean; atk: number // status of the active fighter (reset when it switches out)
  base: number // how hard this side hits: your critters 30, trainers' 22, drowsy wild ones 15
  smart: boolean // trainers pick moves with a plan; wild critters just lash out
}
export interface BattleState { seed: string; turn: number; me: Side; foe: Side; floor: number; needSwitch: boolean }
export type Who = 'me' | 'foe'
export type BattleEvent =
  | { kind: 'use'; who: Who; move: string }
  | { kind: 'miss'; who: Who }
  | { kind: 'damage'; who: Who; amount: number; hp: number; mult: number } // `who` took the damage
  | { kind: 'drain' | 'heal'; who: Who; amount: number; hp: number }
  | { kind: 'drowsy' | 'weaken'; who: Who; already?: boolean } // `who` got drowsy / weaker
  | { kind: 'guard' | 'guarded' | 'doze' | 'floor'; who: Who }
  | { kind: 'faint' | 'sendout'; who: Who; index: number }
export type Action = { move: string } | { switchTo: number }

export const MY_HIT = 30, TRAINER_HIT = 22, WILD_HIT = 15
const side = (team: Fighter[], base: number, smart: boolean): Side => ({ team: team.map((f) => ({ ...f })), active: 0, drowsy: false, guard: false, atk: 1, base, smart })
/** A new battle. `floor` 1 = the foe can't faint (a wild critter you want to catch). */
export function startBattle(seed: string, me: Fighter[], foe: Fighter[], opts: { foeBase?: number; smart?: boolean; floor?: number } = {}): BattleState {
  return { seed, turn: 0, me: side(me, MY_HIT, false), foe: side(foe, opts.foeBase ?? TRAINER_HIT, opts.smart ?? true), floor: opts.floor ?? 0, needSwitch: false }
}
export const activeOf = (s: Side) => s.team[s.active]
export const alive = (s: Side) => s.team.map((f, i) => (f.hp > 0 ? i : -1)).filter((i) => i >= 0)
export const winner = (s: BattleState): Who | null => (!alive(s.foe).length ? 'me' : !alive(s.me).length ? 'foe' : null)

const resetStatus = (x: Side) => { x.drowsy = false; x.guard = false; x.atk = 1 }

function performMove(s: BattleState, who: Who, m: Move, ev: BattleEvent[]) {
  const att = s[who], defWho: Who = who === 'me' ? 'foe' : 'me', def = s[defWho], a = activeOf(att), d = activeOf(def), n = s.turn
  ev.push({ kind: 'use', who, move: m.id })
  if (!moveHits(`${s.seed}:${who}-acc:${n}`, m)) { ev.push({ kind: 'miss', who }); return }
  if (m.power > 0) {
    let amount = Math.round(damage(`${s.seed}:${who}-hit:${n}`, a.level, d.level, m, d.family, att.base) * att.atk * (def.guard ? 0.3 : 1))
    const floor = defWho === 'foe' ? s.floor : 0
    amount = Math.min(amount, Math.max(0, d.hp - floor))
    d.hp -= amount
    ev.push({ kind: 'damage', who: defWho, amount, hp: d.hp, mult: typeMult(m.type, d.family) })
    if (def.guard) { def.guard = false; ev.push({ kind: 'guarded', who: defWho }) }
    if (m.effect === 'drain') { const got = Math.min(100 - a.hp, Math.round(amount / 2)); a.hp += got; ev.push({ kind: 'drain', who, amount: got, hp: a.hp }) }
  } else if (m.effect === 'heal') { const got = Math.min(100 - a.hp, 35); a.hp += got; ev.push({ kind: 'heal', who, amount: got, hp: a.hp }) }
  else if (m.effect === 'lull') { ev.push({ kind: 'drowsy', who: defWho, already: def.drowsy }); def.drowsy = true }
  else if (m.effect === 'guard') { att.guard = true; ev.push({ kind: 'guard', who }) }
  else if (m.effect === 'weaken') { def.atk = Math.max(0.4, def.atk * 0.7); ev.push({ kind: 'weaken', who: defWho }) }
}

/** What the foe does: wild critters hit with a random attack; trainers heal when hurt, set up a guard now and then,
 *  and otherwise pick their best-matched attack. */
export function foeMove(s: BattleState): Move {
  const f = activeOf(s.foe), target = activeOf(s.me), n = s.turn, known = f.moves.map((id) => MOVES[id]).filter(Boolean)
  const hits = known.filter((m) => m.power > 0), r = roll(`${s.seed}:foe-ai:${n}`)
  if (!s.foe.smart || !hits.length) return hits[Math.floor(r * hits.length)] ?? MOVES.pounce
  const heal = known.find((m) => m.effect === 'heal' || m.effect === 'drain')
  if (heal && f.hp < 40 && r < 0.6) return heal
  if (r > 0.85) { const trick = known.find((m) => m.power === 0 && m.effect !== 'heal'); if (trick) return trick }
  return [...hits].sort((x, y) => y.power * typeMult(y.type, target.family) * y.acc - x.power * typeMult(x.type, target.family) * x.acc)[0]
}

/** One turn. You act first; then, if its critter is still up and awake, the foe answers. */
export function act(prev: BattleState, action: Action): { state: BattleState; events: BattleEvent[] } {
  const s: BattleState = structuredClone(prev), ev: BattleEvent[] = []
  if (winner(s)) return { state: prev, events: [] }
  const canSwitch = (i: number) => i >= 0 && i < s.me.team.length && i !== s.me.active && s.me.team[i].hp > 0
  if (s.needSwitch) { // your critter fainted: a free switch, the foe waits
    if (!('switchTo' in action) || !canSwitch(action.switchTo)) return { state: prev, events: [] }
    s.me.active = action.switchTo; resetStatus(s.me); s.needSwitch = false
    ev.push({ kind: 'sendout', who: 'me', index: action.switchTo }); return { state: s, events: ev }
  }
  s.turn++
  if ('switchTo' in action) {
    if (!canSwitch(action.switchTo)) return { state: prev, events: [] }
    s.me.active = action.switchTo; resetStatus(s.me); ev.push({ kind: 'sendout', who: 'me', index: action.switchTo })
  } else {
    const m = MOVES[action.move]; if (!m || !activeOf(s.me).moves.includes(m.id)) return { state: prev, events: [] }
    performMove(s, 'me', m, ev)
  }
  // the foe's critter went down: the next one comes out (no counter this turn)
  if (activeOf(s.foe).hp <= 0) {
    ev.push({ kind: 'faint', who: 'foe', index: s.foe.active })
    const next = alive(s.foe)[0]
    if (next != null) { s.foe.active = next; resetStatus(s.foe); ev.push({ kind: 'sendout', who: 'foe', index: next }) }
    return { state: s, events: ev }
  }
  if (s.floor > 0 && activeOf(s.foe).hp <= s.floor) { ev.push({ kind: 'floor', who: 'foe' }); return { state: s, events: ev } }
  if (s.foe.drowsy && roll(`${s.seed}:doze:${s.turn}`) < 0.5) { ev.push({ kind: 'doze', who: 'foe' }); return { state: s, events: ev } }
  performMove(s, 'foe', foeMove(s), ev)
  if (activeOf(s.me).hp <= 0) {
    ev.push({ kind: 'faint', who: 'me', index: s.me.active })
    if (alive(s.me).length) s.needSwitch = true
  }
  return { state: s, events: ev }
}
