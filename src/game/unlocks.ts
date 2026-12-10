// The rewards shop. Cosmetics cost XP and hero gear costs gold. Your LEVEL comes from total XP and never drops;
// only the spendable balances do.
import { seasonOf, type SeasonId } from '../time'
import type { Settings, Unlock } from '../types'
import { ARMY } from './balance'
import { GEAR } from './gear'
import { treeGlyph } from './trees'
import { UNITS } from './unitTypes'

export type Category = 'theme' | 'sound' | 'trees' | 'weapon' | 'shield' | 'armor' | 'costume'
export type ItemCategory = Category | 'army' // army units are bought but never "equipped"
export type Currency = 'xp' | 'gold'
export interface Bonus { strength?: number; focus?: number; resolve?: number }
export interface Item {
  id: string; category: ItemCategory; key: string; name: string; description: string; cost: number; emoji: string; swatch?: string
  currency?: Currency // what it is paid in; xp when absent
  bonus?: Bonus // hero stats it adds while equipped
  season?: SeasonId // limited edition: can only be BOUGHT in this season (what you already own stays yours)
}

export const CATEGORIES: { id: Category; title: string; blurb: string }[] = [
  { id: 'theme', title: 'Colour themes', blurb: 'Changes the accent colour of the timer, charts and buttons.' },
  { id: 'sound', title: 'Alarm sounds', blurb: 'Plays when a session ends.' },
  { id: 'trees', title: 'Tree sets', blurb: 'New trees grow in this style; trees you already grew keep theirs.' },
  { id: 'weapon', title: 'Weapons', blurb: 'Raises Strength or Focus.' },
  { id: 'shield', title: 'Shields', blurb: 'Raises Resolve.' },
  { id: 'armor', title: 'Armor', blurb: 'Raises Resolve and Strength.' },
  { id: 'costume', title: 'Costumes', blurb: 'Headgear. Some add Focus or Resolve.' },
]
export const GEAR_CATEGORIES = CATEGORIES.filter((c) => ['weapon', 'shield', 'armor', 'costume'].includes(c.id))
export const COSMETIC_CATEGORIES = CATEGORIES.filter((c) => ['theme', 'sound', 'trees'].includes(c.id))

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

  ...GEAR,

  // Army: one purchase record per unit, numbered per type (army-archer-1, army-archer-2, ...). Two devices recruiting the
  // same numbered unit write the same record, so that is one purchase, not two.
  ...UNITS.flatMap((u) => Array.from({ length: ARMY.perType }, (_, i) => ({
    id: `army-${u.id}-${i + 1}`, category: 'army' as const, key: `${u.id}-${i + 1}`, name: u.name, description: u.blurb, cost: u.cost, emoji: '⚔️', currency: 'gold' as const,
  }))),
]

const live = (u: Unlock[]) => u.filter((x) => !x.deleted)
/** Can this item be bought on this day? Everything can, except a seasonal piece out of its season. */
export const inSeason = (item: Item, day: string) => !item.season || seasonOf(day).id === item.season
export const itemFor = (category: Category, key: string) => CATALOG.find((i) => i.category === category && i.key === key)
export const isOwned = (item: Item, unlocks: Unlock[]) => item.cost === 0 || live(unlocks).some((u) => u.id === item.id)

// Price paid at purchase time is what counts, so a later price change never alters anyone's balance.
// A purchase of an id we do not know (an older build, or an item removed later) is treated as XP, as before gear existed.
const currencyOf = (id: string): Currency => (id.startsWith('wild:') ? 'gold' : CATALOG.find((i) => i.id === id)?.currency ?? 'xp') // wild:<encounter> = an orb bought with gold
const spentIn = (unlocks: Unlock[], c: Currency) => live(unlocks).filter((u) => currencyOf(u.id) === c).reduce((a, u) => a + u.cost, 0)
export const spentXp = (unlocks: Unlock[]) => spentIn(unlocks, 'xp')
export const spentGold = (unlocks: Unlock[]) => spentIn(unlocks, 'gold')
export const spendableXp = (totalXp: number, unlocks: Unlock[]) => Math.max(0, totalXp - spentXp(unlocks))
export const spendableGold = (earnedGold: number, unlocks: Unlock[]) => Math.max(0, earnedGold - spentGold(unlocks))
export const balanceFor = (item: Item, balances: { xp: number; gold: number }) => (item.currency === 'gold' ? balances.gold : balances.xp)

/** The key to actually USE: the equipped one if it is owned and exists, else the free default. (Settings can arrive
 *  from another device before the purchase record does, so never trust the equipped key blindly.) */
export const DEFAULT_KEY: Record<Category, string> = { theme: 'default', sound: 'beep', trees: 'default', weapon: 'wooden', shield: 'wooden', armor: 'cloth', costume: 'none' }
/** Which setting stores the equipped key of each category. */
export const SETTING_OF: Record<Category, keyof Settings> = { theme: 'accent', sound: 'alarmSound', trees: 'treeSet', weapon: 'weapon', shield: 'shield', armor: 'armor', costume: 'costume' }
export function effectiveKey(category: Category, key: string, unlocks: Unlock[]): string {
  const item = itemFor(category, key)
  return item && isOwned(item, unlocks) ? key : DEFAULT_KEY[category]
}

type EquipSettings = Pick<Settings, 'accent' | 'alarmSound' | 'treeSet' | 'weapon' | 'shield' | 'armor' | 'costume'>
export const equippedKeys = (settings: EquipSettings, unlocks: Unlock[]): Record<Category, string> => ({
  theme: effectiveKey('theme', settings.accent, unlocks), sound: effectiveKey('sound', settings.alarmSound, unlocks), trees: effectiveKey('trees', settings.treeSet, unlocks),
  weapon: effectiveKey('weapon', settings.weapon, unlocks), shield: effectiveKey('shield', settings.shield, unlocks),
  armor: effectiveKey('armor', settings.armor, unlocks), costume: effectiveKey('costume', settings.costume, unlocks),
})

export const emojiFor = (kind: Parameters<typeof treeGlyph>[0], settings: Pick<Settings, 'treeSet'>, unlocks: Unlock[]) =>
  treeGlyph(kind, effectiveKey('trees', settings.treeSet, unlocks)).emoji
