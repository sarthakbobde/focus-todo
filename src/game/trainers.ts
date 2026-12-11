// Trainers on the road: ten rivals (each a bad focus habit) waiting at fixed points along the journey. Once your
// focus has walked you past one, they challenge you to a team battle (up to three critters a side). Beat them once
// for their prize purse.
//   trainer:<id>   you beat that trainer (cost 0; the prize is added to your gold, see critterGold)
import type { Category } from './unlocks'
import type { Unlock } from '../types'
import { activeMoves, badgeGold, stageAt, type Critter } from './critters'
import type { Fighter } from './critterBattle'

export interface Trainer {
  id: string; name: string; title: string
  at: number // focus minutes along the road where they stand
  team: [string, number][] // [family, level]
  prize: number; quote: string; lose: string; win: string
  gear: Record<Category, string>
}
const G = (weapon: string, shield: string, armor: string, costume: string) => ({ weapon, shield, armor, costume }) as Record<Category, string>
export const TRAINERS: Trainer[] = [
  { id: 'sam', name: 'Snooze-button Sam', title: 'Sleepyhead', at: 30, team: [['gloom', 3], ['gloom', 4]], prize: 80,
    quote: 'Five more minutes… then I\'ll battle you!', lose: 'Okay, okay! I\'m awake now!', win: 'Zzz… see, napping works.', gear: G('wooden', 'wooden', 'cloth', 'straw') },
  { id: 'tia', name: 'Tab-hoarder Tia', title: 'Browser Mage', at: 120, team: [['moth', 3], ['gloom', 7]], prize: 120,
    quote: 'I have 87 tabs open and every one is important!', lose: 'Fine… I\'ll close a few.', win: 'Tab 88: "how to win battles". Worked!', gear: G('wand', 'wooden', 'cloth', 'wizard') },
  { id: 'dex', name: 'Doomscroller Dex', title: 'Feed Diver', at: 260, team: [['puddle', 9], ['zap', 9], ['chirp', 10]], prize: 160,
    quote: 'Just one more scroll and I\'ll be ready…', lose: 'Wait, it\'s dark outside already?', win: 'Ha! I saw that move in a video.', gear: G('trident', 'iron', 'leather', 'cap') },
  { id: 'pia', name: 'Perfectionist Pia', title: 'Polisher', at: 480, team: [['pebble', 12], ['sprout', 13]], prize: 220,
    quote: 'My critters aren\'t ready. They\'ll never be ready. Battle!', lose: 'It was… good enough. Huh.', win: 'Flawless. Well, nearly.', gear: G('iron', 'gold', 'chain', 'top') },
  { id: 'mo', name: 'Meeting-goer Mo', title: 'Calendar Knight', at: 750, team: [['zap', 14], ['pebble', 15], ['flurry', 16]], prize: 280,
    quote: 'Let\'s sync on this battle. I\'ll send an invite.', lose: 'This could have been an email.', win: 'Great alignment, team.', gear: G('axe', 'iron', 'chain', 'helmet') },
  { id: 'ines', name: 'Inbox Ines', title: 'Mail Sorter', at: 1100, team: [['dune', 18], ['flurry', 19]], prize: 340,
    quote: 'I\'ll battle you right after I reach inbox zero.', lose: '…3,214 unread. Sigh.', win: 'Archived you!', gear: G('bow', 'crystal', 'leather', 'grad') },
  { id: 'simon', name: 'Someday Simon', title: 'Tomorrow Walker', at: 1550, team: [['cinder', 21], ['magmite', 22], ['dune', 22]], prize: 420,
    quote: 'I was going to train them someday. Today is close enough!', lose: 'Today, you won. Tomorrow, maybe me.', win: 'Someday came early!', gear: G('axe', 'dragon', 'leather', 'pirate') },
  { id: 'nell', name: 'Notification Nell', title: 'Ping Queen', at: 2150, team: [['zap', 25], ['gloom', 25], ['chirp', 26]], prize: 500,
    quote: 'Ding! Ding! Ding! Did you see that? Battle!', lose: 'Do Not Disturb… maybe that\'s the trick.', win: 'Bzzt! Notified: you lost.', gear: G('wand', 'gold', 'plate', 'crown') },
  { id: 'max', name: 'Multitask Max', title: 'Juggler', at: 3000, team: [['flurry', 28], ['magmite', 29], ['puddle', 29]], prize: 600,
    quote: 'I\'m battling you, answering mail and cooking dinner at once!', lose: 'I… dropped everything.', win: 'Did I win? I wasn\'t watching.', gear: G('trident', 'crystal', 'plate', 'viking') },
  { id: 'bryn', name: 'Burnout Bryn', title: 'The Last Rival', at: 4200, team: [['cinder', 32], ['gloom', 33], ['wyrm', 34]], prize: 800,
    quote: 'I worked 90 hours this week. Rest is for the weak!', lose: 'Maybe… breaks are the secret. Thank you.', win: 'See? Never stop. Never sleep.', gear: G('iron', 'dragon', 'dragon', 'helmet') },
]
export const trainer = (id: string) => TRAINERS.find((t) => t.id === id)

const live = (u: Unlock[]) => u.filter((x) => !x.deleted)
export const beatenTrainers = (unlocks: Unlock[]) => new Set(live(unlocks).filter((u) => u.id.startsWith('trainer:')).map((u) => u.id.slice(8)))
export const trainerGold = (unlocks: Unlock[]) => { const b = beatenTrainers(unlocks); return TRAINERS.filter((t) => b.has(t.id)).reduce((a, t) => a + t.prize, 0) }
/** All the gold your critters earned: gym purses and trainer prizes. */
export const critterGold = (unlocks: Unlock[]) => badgeGold(unlocks) + trainerGold(unlocks)

export type TrainerState = 'ahead' | 'waiting' | 'beaten'
/** Ahead (you haven't walked that far), waiting for you, or beaten. Once you pass the Moon Gate, every rival is in reach. */
export const trainerState = (t: Trainer, focusMinutes: number, beaten: Set<string>): TrainerState => (beaten.has(t.id) ? 'beaten' : focusMinutes >= t.at ? 'waiting' : 'ahead')

export const fighterOf = (family: string, level: number): Fighter => ({ family, level, stage: stageAt(level), shiny: false, moves: activeMoves(family, level), hp: 100 })
export const trainerTeam = (t: Trainer): Fighter[] => t.team.map(([f, l]) => fighterOf(f, l))
/** Your side: the lead first, then your two highest-level critters. */
export function myTeam(party: Critter[], lead: Critter | null, size = 3): Critter[] {
  const rest = party.filter((c) => c.id !== lead?.id).sort((a, b) => b.level - a.level || a.caughtAt - b.caughtAt)
  return [...(lead ? [lead] : []), ...rest].slice(0, size)
}
export const asFighter = (c: Critter): Fighter => ({ family: c.family, stage: c.stage, level: c.level, shiny: c.shiny, moves: c.moves, hp: 100 })
