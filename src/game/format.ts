// "7/10", or hours for the time-based achievements (their target is stored in minutes).
export const progressText = (id: string, value: number, target: number) =>
  id.startsWith('hours') ? `${Math.floor(Math.min(value, target) / 60)}/${target / 60} h` : `${Math.min(value, target)}/${target}`

/** A line that cheers you on instead of a bare "3/10": how close you are, and what is left. */
export function encourage(id: string, value: number, target: number): string {
  const hours = id.startsWith('hours'), unit = hours ? 60 : 1
  const left = Math.max(0, Math.ceil((target - value) / unit)), pct = value / target
  const togo = `${left}${hours ? ' h' : ''} to go`
  if (left <= 0) return 'Done!'
  if (!hours && left === 1) return value > 0 ? "One more and it's yours! 🎉" : 'Just one step away. Start now! 🚀'
  if (pct >= 0.75) return `So close! Only ${togo} 🔥`
  if (pct >= 0.5) return `Over halfway, ${togo} 💪`
  if (value > 0) return `Great start, ${togo}`
  return `${togo}. Every journey starts with one step.`
}

// 'Today', or 'Fri, Dec 4' for a 'YYYY-MM-DD' calendar day.
export const prettyDay = (k: string, today?: string) => {
  if (today && k === today) return 'Today'
  return new Date(`${k}T12:00:00Z`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
}
