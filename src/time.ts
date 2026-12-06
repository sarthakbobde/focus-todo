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

/** The next occurrence AFTER `after` (usually today). Missed occurrences are skipped, so an overdue daily task you finally tick
 *  comes back tomorrow instead of once per missed day (which let you complete the same chore many times in one sitting). */
export function nextDueAfter(due: string, repeat: 'daily' | 'weekly' | 'monthly', after: string): string {
  let d = nextDue(due, repeat)
  for (let i = 0; i < 2000 && d <= after; i++) d = nextDue(d, repeat)
  return d
}

// ---- <input type="datetime-local"> in a chosen time zone ------------------------------------------------------------
// The browser's input has no zone, so we convert in the user's chosen zone (Settings), the same one the reports use.
const partFormatters = new Map<string, Intl.DateTimeFormat>()
function zoneParts(ts: number, timeZone: string) {
  let f = partFormatters.get(timeZone)
  if (!f) partFormatters.set(timeZone, (f = new Intl.DateTimeFormat('en-CA', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })))
  return Object.fromEntries(f.formatToParts(ts).map((p) => [p.type, p.value])) as Record<string, string>
}
/** 'YYYY-MM-DDTHH:mm' as the wall clock reads in that zone. */
export function toLocalInput(ts: number, timeZone: string): string {
  const p = zoneParts(ts, timeZone)
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`
}
/** The instant that reads 'YYYY-MM-DDTHH:mm' on the wall clock of that zone (null if the text is not that shape). Settles on a DST edge. */
export function fromLocalInput(text: string, timeZone: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(text)
  if (!m) return null
  const want = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5])
  let ts = want
  for (let i = 0; i < 3; i++) { const p = zoneParts(ts, timeZone); ts += want - Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) }
  return ts
}

// ---- ISO weeks (Monday to Sunday) and meteorological seasons -------------------------------------------------------------
/** The Monday of the week containing this day. */
export function weekStart(day: string): string {
  const dow = (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7 // Monday = 0
  return addDays(day, -dow)
}
/** 'YYYY-Www' by ISO 8601 (the week belongs to the year of its Thursday). */
export function isoWeekKey(day: string): string {
  const th = addDays(weekStart(day), 3), year = th.slice(0, 4)
  const week = Math.floor((Date.parse(`${th}T00:00:00Z`) - Date.parse(`${year}-01-01T00:00:00Z`)) / 86_400_000 / 7) + 1
  return `${year}-W${String(week).padStart(2, '0')}`
}
export type SeasonId = 'winter' | 'spring' | 'summer' | 'autumn'
export const SEASON_NAMES: Record<SeasonId, string> = { winter: 'Winter', spring: 'Spring', summer: 'Summer', autumn: 'Autumn' }
/** Meteorological seasons (winter = Dec to Feb, and Jan/Feb belong to the winter that began the December before). */
export function seasonOf(day: string): { id: SeasonId; year: number; key: string; label: string } {
  const m = +day.slice(5, 7), y = +day.slice(0, 4)
  const id: SeasonId = m === 12 || m <= 2 ? 'winter' : m <= 5 ? 'spring' : m <= 8 ? 'summer' : 'autumn'
  const year = id === 'winter' && m <= 2 ? y - 1 : y
  return { id, year, key: `${id}-${year}`, label: id === 'winter' ? `Winter ${year}/${String(year + 1).slice(2)}` : `${SEASON_NAMES[id]} ${year}` }
}
