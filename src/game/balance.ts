// Every number that decides how strong the hero is lives here, so tuning the game never means hunting through the code.
// (XP numbers are in xp.ts. The battle numbers join this file in 7.2.)

// Gold is earned from the same history as XP, but with NO combo bonus: it is plain effort, and it is spent on gear.
export const GOLD = {
  perMinute: 1, // per focused minute (a session counts at most XP.maxMinutesPerSession minutes)
  taskDone: 10,
  goalDay: 25,
}

// Base stats come from history; gear adds on top.
export const STATS = {
  strengthPerMinutes: 60, // +1 Strength per focused hour
  longSessionMin: 45, // a session this long or longer counts toward Focus
  focusPerLongSession: 1,
  resolvePerStreakDay: 1, // uses the LONGEST streak so a bad week never lowers it
}
