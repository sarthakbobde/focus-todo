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
  bossEvery: 7, // every Sunday is a boss: tougher, richer, and losing to it never breaks your win streak
  maxHistoryShown: 14,
  // The weekly campaign (from this Monday on; earlier days keep the old one-fight-a-day rules, so history never changes).
  campaignStart: '2026-12-14',
  reinforceShare: 0.25, // each surviving enemy helps today's fight: it adds this share of its remaining HP
  armyClear: 1.5, // each day your army wears survivors down by (army bonus x this x the day's enemy HP)
  clearGoldShare: 0.5, // a survivor that finally falls pays this share of its usual gold
  carryCap: 3, // survivors that carry into the next week
  // The Sunday showdown (from this Sunday on): every enemy still on the field joins the boss for one big fight.
  gatherStart: '2026-12-13',
  bossReinforceShare: 0.5, // on Sunday each survivor adds this share of its remaining HP (a weekday fight uses reinforceShare)
}

// The army: units you recruit with gold. Each adds a flat share of damage in the daily battle.
export const ARMY = {
  perType: 4, // at most this many of each kind
  total: 10, // and at most this many in all, so power cannot grow without limit
}

// Pets: eggs, potions and food drop from finished sessions (derived from the session id, so every device agrees).
export const PETS = {
  eggChance: 1 / 6, potionChance: 1 / 8, foodChance: 1 / 4, // per completed 25-minute session
  refMinutes: 25, minLuck: 0.4, maxLuck: 2, // longer sessions roll better, very short ones worse
  dragonShare: 0.5, // on a boss day, this share of the eggs you find are dragon eggs (never on other days)
  feedsToMount: 5, // this many foods turn a pet into a mount
  petBonus: 0.005, mountBonus: 0.01, bonusCap: 0.08, // damage in the daily battle, capped
}

// Daily quests and the weekly challenge. All derived from sessions and tasks: nothing is stored.
export const QUESTS = {
  reward: { easy: { xp: 20, gold: 5 }, medium: { xp: 35, gold: 10 }, hard: { xp: 60, gold: 20 } },
  perfectDayXp: 25, // all three quests on one day
  weeklyReward: { xp: 150, gold: 40 },
  seasonBadgeWeeks: 6, // weekly challenges needed in one season for its badge
}
