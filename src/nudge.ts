// "You forgot to start the timer" support. Per-device on purpose (like notification permission): the reminder is about THIS screen,
// so the settings live in localStorage and are never synced. Everything decision-making is a pure function so it is easy to test.
export interface NudgeConfig { on: boolean; idleMin: number; fromHour: number; toHour: number }
export const DEFAULT_NUDGE: NudgeConfig = { on: false, idleMin: 20, fromHour: 9, toHour: 18 }
const KEY = 'focus-todo-nudge'

export function loadNudge(): NudgeConfig {
  try { const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (raw && typeof raw === 'object') return sanitize(raw) } catch { /* private mode or bad JSON: defaults */ }
  return DEFAULT_NUDGE
}
export function saveNudge(c: NudgeConfig) { try { localStorage.setItem(KEY, JSON.stringify(c)) } catch { /* it just will not persist */ } }
export const sanitize = (c: Partial<NudgeConfig>): NudgeConfig => {
  const n = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : d)
  const fromHour = n(c.fromHour, 0, 23, DEFAULT_NUDGE.fromHour)
  return { on: c.on === true, idleMin: n(c.idleMin, 5, 240, DEFAULT_NUDGE.idleMin), fromHour, toHour: Math.max(fromHour + 1, n(c.toHour, 1, 24, DEFAULT_NUDGE.toHour)) }
}

export interface NudgeInput {
  now: number; minuteOfDay: number; cfg: NudgeConfig
  status: 'idle' | 'running' | 'paused'
  lastActivity: number | null // end of the latest focus session, or null if there is none
  openedAt: number // when this app/tab became active, so you are not nagged the instant you open it
  dismissedAt: number | null // "Not now": stays quiet for one idle period
}
/** Should we remind you now? Only inside your hours, with no timer running, and after a full idle period of nothing. */
export function nudgeDue(i: NudgeInput): boolean {
  if (!i.cfg.on || i.status !== 'idle') return false
  if (i.minuteOfDay < i.cfg.fromHour * 60 || i.minuteOfDay >= i.cfg.toHour * 60) return false
  const quiet = i.cfg.idleMin * 60_000
  const since = Math.max(i.lastActivity ?? 0, i.openedAt, i.dismissedAt ?? 0)
  return i.now - since >= quiet
}
