import type { Session } from './types'
// Rules for sessions you log or edit by hand. Everything else (XP, streak, forest, battle, drops) is derived from the sessions, so
// these rules are what keeps the games honest: no time that has not happened yet, and no absurd lengths.
export const MAX_MANUAL_MIN = 12 * 60
export const MIN_MANUAL_MIN = 1

/** Why this start time and length cannot be saved (null = fine). */
export function checkSession(startedAt: number | null, minutes: number, now: number): string | null {
  if (startedAt === null || !Number.isFinite(startedAt)) return 'Pick a valid date and time.'
  if (!Number.isFinite(minutes) || !Number.isInteger(minutes)) return 'Enter the length in whole minutes.'
  if (minutes < MIN_MANUAL_MIN) return `A session is at least ${MIN_MANUAL_MIN} minute.`
  if (minutes > MAX_MANUAL_MIN) return `A session can be at most ${MAX_MANUAL_MIN / 60} hours.`
  if (startedAt + minutes * 60_000 > now + 60_000) return 'That session would end in the future.'
  return null
}

/** A finished session that shares time with [startedAt, startedAt + minutes): you cannot focus twice at once. */
export function overlapping(sessions: Session[], startedAt: number, minutes: number, exceptId?: string): Session | null {
  const end = startedAt + minutes * 60_000
  return sessions.find((x) => !x.deleted && x.id !== exceptId && (x.status ?? 'completed') === 'completed' && x.startedAt < end && x.startedAt + x.durationMs > startedAt) ?? null
}
export const overlapMessage = (x: Session, tz: string) => {
  const t = (ms: number) => new Date(ms).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', timeZone: tz })
  return `That overlaps a session you already logged (${t(x.startedAt)}–${t(x.startedAt + x.durationMs)}). Pick another time.`
}
