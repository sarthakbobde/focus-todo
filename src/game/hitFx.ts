// A tiny event channel for "you just hurt the enemy": the Celebration listener (which already knows when a session or task has
// just been finished on THIS device) emits, and the enemy sprites react. Nothing is stored; sync and reloads never replay it.
export interface Hit { id: number; damage: number; defeated: boolean }
type Fn = (h: Hit) => void
const listeners = new Set<Fn>()
let seq = 0
export const emitHit = (damage: number, defeated: boolean) => { const h = { id: ++seq, damage, defeated }; listeners.forEach((f) => f(h)) }
export const onHit = (f: Fn) => { listeners.add(f); return () => { listeners.delete(f) } }
