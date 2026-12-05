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

// The daily battle. Your focus is damage; the enemy's HP is set so an ordinary day is a fair fight.
export const BATTLE = {
  baseHp: 100, // an enemy of difficulty 1.0 has as much HP as 100 raw damage, i.e. about four 25-minute sessions with no combo
  strengthPower: 0.02, // +2% damage per Strength
  focusPower: 0.01, // +1% damage per Focus
  resolveShrink: 0.005, // -0.5% enemy HP per Resolve...
  resolveCap: 0.4, // ...at most -40%
  taskDamage: 20, // a finished task hits too
  bossEvery: 7, // every 7th day is a boss: tougher, richer, and losing to it never breaks your win streak
  maxHistoryShown: 14,
}

// The army: units you recruit with gold. Each adds a flat share of damage in the daily battle.
export const ARMY = {
  perType: 4, // at most this many of each kind
  total: 10, // and at most this many in all, so power cannot grow without limit
}
