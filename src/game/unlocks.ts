// The rewards shop. Items cost XP; your LEVEL comes from total XP and never drops, only the spendable balance does.
import type { Settings, Unlock } from '../types'
import { treeGlyph } from './trees'

export type Category = 'theme' | 'sound' | 'trees'
export interface Item { id: string; category: Category; key: string; name: string; description: string; cost: number; emoji: string; swatch?: string }

export const CATEGORIES: { id: Category; title: string; blurb: string }[] = [
  { id: 'theme', title: 'Colour themes', blurb: 'Changes the accent colour of the timer, charts and buttons.' },
  { id: 'sound', title: 'Alarm sounds', blurb: 'Plays when a session ends.' },
  { id: 'trees', title: 'Tree sets', blurb: 'Redraws your forest.' },
]

// cost 0 = included from the start (never stored as a purchase)
export const CATALOG: Item[] = [
  { id: 'theme-default', category: 'theme', key: 'default', name: 'Tomato', description: 'The classic red.', cost: 0, emoji: '🍅', swatch: '#e5484d' },
  { id: 'theme-ocean', category: 'theme', key: 'ocean', name: 'Ocean', description: 'Calm and blue.', cost: 150, emoji: '🌊', swatch: '#2f80ed' },
  { id: 'theme-emerald', category: 'theme', key: 'emerald', name: 'Emerald', description: 'Fresh forest green.', cost: 150, emoji: '🌿', swatch: '#1f9d6b' },
  { id: 'theme-sunset', category: 'theme', key: 'sunset', name: 'Sunset', description: 'Warm orange.', cost: 150, emoji: '🌇', swatch: '#d9480f' },
  { id: 'theme-grape', category: 'theme', key: 'grape', name: 'Grape', description: 'Deep purple.', cost: 150, emoji: '🍇', swatch: '#8e4ec6' },
  { id: 'theme-rose', category: 'theme', key: 'rose', name: 'Rose', description: 'Bold pink.', cost: 150, emoji: '🌹', swatch: '#d6409f' },

  { id: 'sound-beep', category: 'sound', key: 'beep', name: 'Beep', description: 'Three short beeps.', cost: 0, emoji: '🔔' },
  { id: 'sound-chime', category: 'sound', key: 'chime', name: 'Chime', description: 'A soft two-note chime.', cost: 100, emoji: '🎐' },
  { id: 'sound-bell', category: 'sound', key: 'bell', name: 'Bell', description: 'A single ringing bell.', cost: 100, emoji: '🛎️' },
  { id: 'sound-marimba', category: 'sound', key: 'marimba', name: 'Marimba', description: 'A bright rising arpeggio.', cost: 100, emoji: '🎶' },

  { id: 'trees-default', category: 'trees', key: 'default', name: 'Evergreen', description: '🌱 🌲 🌳 🌴', cost: 0, emoji: '🌲' },
  { id: 'trees-blossom', category: 'trees', key: 'blossom', name: 'Blossom garden', description: '🌱 🌷 🌸 🌺', cost: 200, emoji: '🌸' },
  { id: 'trees-autumn', category: 'trees', key: 'autumn', name: 'Autumn', description: '🌱 🍂 🍁 🎃', cost: 200, emoji: '🍁' },
  { id: 'trees-orchard', category: 'trees', key: 'orchard', name: 'Orchard', description: '🌱 🍎 🍊 🍇', cost: 200, emoji: '🍎' },
]

const live = (u: Unlock[]) => u.filter((x) => !x.deleted)
export const itemFor = (category: Category, key: string) => CATALOG.find((i) => i.category === category && i.key === key)
export const isOwned = (item: Item, unlocks: Unlock[]) => item.cost === 0 || live(unlocks).some((u) => u.id === item.id)

// Price paid at purchase time is what counts, so a later price change never alters anyone's balance.
export const spentXp = (unlocks: Unlock[]) => live(unlocks).reduce((a, u) => a + u.cost, 0)
export const spendableXp = (totalXp: number, unlocks: Unlock[]) => Math.max(0, totalXp - spentXp(unlocks))

/** The key to actually USE: the equipped one if it is owned and exists, else the free default. (Settings can arrive
 *  from another device before the purchase record does, so never trust the equipped key blindly.) */
export const DEFAULT_KEY: Record<Category, string> = { theme: 'default', sound: 'beep', trees: 'default' }
export function effectiveKey(category: Category, key: string, unlocks: Unlock[]): string {
  const item = itemFor(category, key)
  return item && isOwned(item, unlocks) ? key : DEFAULT_KEY[category]
}

export const equippedKeys = (settings: Pick<Settings, 'accent' | 'alarmSound' | 'treeSet'>, unlocks: Unlock[]) => ({
  theme: effectiveKey('theme', settings.accent, unlocks), sound: effectiveKey('sound', settings.alarmSound, unlocks), trees: effectiveKey('trees', settings.treeSet, unlocks),
})

export const emojiFor = (kind: Parameters<typeof treeGlyph>[0], settings: Pick<Settings, 'treeSet'>, unlocks: Unlock[]) =>
  treeGlyph(kind, effectiveKey('trees', settings.treeSet, unlocks)).emoji
