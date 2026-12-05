// "7/10", or hours for the time-based achievements (their target is stored in minutes).
export const progressText = (id: string, value: number, target: number) =>
  id.startsWith('hours') ? `${Math.floor(Math.min(value, target) / 60)}/${target / 60} h` : `${Math.min(value, target)}/${target}`

// 'Today', or 'Fri, Dec 4' for a 'YYYY-MM-DD' calendar day.
export const prettyDay = (k: string, today?: string) => {
  if (today && k === today) return 'Today'
  return new Date(`${k}T12:00:00Z`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })
}
