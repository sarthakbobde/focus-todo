// A tiny event channel for "you just hurt the enemy": the Celebration listener (which already knows when a session or task has
// just been finished on THIS device) emits, and the enemy sprites react. Nothing is stored; sync and reloads never replay it.
export interface Hit { id: number; damage: number; defeated: boolean }
type Fn = (h: Hit) => void
export type Channel = 'live' | 'replay' // replays play on their own channel so they never make today's enemy flinch
const listeners = new Map<Fn, Channel>()
let seq = 0
export const emitHit = (damage: number, defeated: boolean, channel: Channel = 'live') => { const h = { id: ++seq, damage, defeated }; listeners.forEach((c, f) => { if (c === channel) f(h) }) }
export const onHit = (f: Fn, channel: Channel = 'live') => { listeners.set(f, channel); return () => { listeners.delete(f) } }
