// "Keep going": you finished a pomodoro, the alarm rang and the timer moved on to a break, but you carried on working.
// Keep going turns that session into a stopwatch that started when the session did, so the extra time (including the minutes
// since the alarm) is counted. Finishing it overwrites the same session record (same id) with the full length, so nothing is
// double counted. Pure rules here; the store action is `keepGoing`.
import type { Mode, Session } from './types'

export const OVERTIME_WINDOW_MS = 20 * 60_000

/** The session you can still extend, or null. Needs a break waiting (idle) right after a timer-made focus session. */
export function overtimeCandidate(sessions: Session[], mode: Mode, status: 'idle' | 'running' | 'paused', now: number): Session | null {
  if (status !== 'idle' || (mode !== 'short' && mode !== 'long')) return null
  let best: Session | null = null
  for (const s of sessions) {
    if (s.deleted || (s.status ?? 'completed') !== 'completed' || !s.id.startsWith('focus-') || s.id.endsWith('-x')) continue // only timer-made sessions
    if (!best || s.startedAt + s.durationMs > best.startedAt + best.durationMs) best = s
  }
  if (!best) return null
  const end = best.startedAt + best.durationMs
  return now >= end && now - end <= OVERTIME_WINDOW_MS ? best : null
}
