// Calendar-day helpers. Reports must group by the user's local day, not UTC, otherwise
// a session at 11pm lands on "tomorrow". Days are represented as 'YYYY-MM-DD' strings.

export const defaultTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'

// Building an Intl.DateTimeFormat is expensive (tens of microseconds), and reports format tens of thousands of
// timestamps, so formatters are created once per zone and reused.
const dayFormatters = new Map<string, Intl.DateTimeFormat>()
export function dayKey(ts: number, timeZone: string): string {
  let f = dayFormatters.get(timeZone)
  // 'en-CA' formats as YYYY-MM-DD.
  if (!f) dayFormatters.set(timeZone, (f = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })))
  return f.format(ts)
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

// Next occurrence of a recurring task. Monthly clamps to the end of shorter months
// (Jan 31 -> Feb 28), and keeps the original day-of-month where possible only from the due date itself.
export function nextDue(due: string, repeat: 'daily' | 'weekly' | 'monthly'): string {
  if (repeat === 'daily') return addDays(due, 1)
  if (repeat === 'weekly') return addDays(due, 7)
  const y = +due.slice(0, 4), m = +due.slice(5, 7), d = +due.slice(8, 10)
  const ny = m === 12 ? y + 1 : y, nm = m === 12 ? 1 : m + 1
  const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate()
  return `${ny}-${String(nm).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`
}
