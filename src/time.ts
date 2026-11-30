// Calendar-day helpers. Reports must group by the user's local day, not UTC, otherwise
// a session at 11pm lands on "tomorrow". Days are represented as 'YYYY-MM-DD' strings.

export const defaultTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'

export function dayKey(ts: number, timeZone: string): string {
  // 'en-CA' formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ts)
}

// Calendar arithmetic on the key itself, so DST (23h/25h days) can never skip or repeat a day.
export function addDays(key: string, n: number): string {
  const d = new Date(`${key}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

// Oldest -> newest, ending at the day containing `now`.
export function lastDays(n: number, now: number, timeZone: string): string[] {
  const today = dayKey(now, timeZone)
  return Array.from({ length: n }, (_, i) => addDays(today, i - (n - 1)))
}

export const weekdayLabel = (key: string) =>
  new Date(`${key}T12:00:00Z`).toLocaleDateString(undefined, { weekday: 'short', timeZone: 'UTC' })
