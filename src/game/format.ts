// "7/10", or hours for the time-based achievements (their target is stored in minutes).
export const progressText = (id: string, value: number, target: number) =>
  id.startsWith('hours') ? `${Math.floor(Math.min(value, target) / 60)}/${target / 60} h` : `${Math.min(value, target)}/${target}`
