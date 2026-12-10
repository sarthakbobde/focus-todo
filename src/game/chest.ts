// The daily treasure chest. Finish CHEST.sessions focus sessions in a day and that day's chest is yours.
// Its loot is decided by the date alone (a stable hash), so it is the same on every device, cannot be re-rolled,
// and the gold is derived like every other reward: nothing is stored except whether you have watched it open.
import { sessionDay } from '../reports/compute'
import type { Session } from '../types'
import { roll } from './pets'
import { analyzeSessions } from './xp'

export const CHEST = { sessions: 2 } as const
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary'
export interface Loot { rarity: Rarity; gold: number; line: string }

const LINES: Record<Rarity, string[]> = {
  common: ['A handful of coins. Every bit counts.', 'Some coins and a pebble. You keep the coins.', 'Coins! And a note: "Keep going."'],
  rare: ['A silver-lined pouch!', 'The chest hums. Shiny coins inside!', 'A pouch of polished coins!'],
  epic: ['A heavy chest of gold!', 'Gold spills over the edge!', 'An adventurer\'s stash!'],
  legendary: ['THE DRAGON\'S HOARD!', 'A legendary haul. The forest whispers your name.', 'Jackpot! Even the slime is impressed.'],
}

/** What the chest of a given day holds. Pure and deterministic. */
export function chestLoot(day: string): Loot {
  const r = roll(`chest:${day}`), r2 = roll(`chest-amount:${day}`)
  const rarity: Rarity = r < 0.04 ? 'legendary' : r < 0.16 ? 'epic' : r < 0.42 ? 'rare' : 'common'
  const [lo, hi] = { common: [12, 25], rare: [30, 50], epic: [60, 90], legendary: [150, 200] }[rarity]
  const lines = LINES[rarity]
  return { rarity, gold: lo + Math.floor(r2 * (hi - lo + 1)), line: lines[Math.floor(roll(`chest-line:${day}`) * lines.length)] }
}

/** Every chest you have earned (gold included in your total), and where today's stands. */
export function chestReport(sessions: Session[], tz: string, today: string) {
  const perDay = new Map<string, number>()
  for (const { session: s } of analyzeSessions(sessions).rows) { const d = sessionDay(s, tz); perDay.set(d, (perDay.get(d) ?? 0) + 1) } // same sessions that earn XP: duplicates do not count
  let gold = 0, count = 0
  for (const [d, n] of perDay) if (n >= CHEST.sessions && d <= today) { gold += chestLoot(d).gold; count++ }
  const todayN = perDay.get(today) ?? 0
  return { gold, count, today: { day: today, sessions: todayN, left: Math.max(0, CHEST.sessions - todayN), earned: todayN >= CHEST.sessions, loot: chestLoot(today) } }
}
