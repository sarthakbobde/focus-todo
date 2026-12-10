// Hero gear. Bought with gold, equipped one per slot. Gear changes how the hero looks and adds to the three stats.
import type { Item } from './unlocks'

const g = (category: Item['category'], key: string, name: string, description: string, cost: number, emoji: string, extra: Partial<Item> = {}): Item =>
  ({ id: `${category}-${key}`, category, key, name, description, cost, emoji, currency: 'gold', ...extra })

// Keys are permanent (purchases point at them): 'cap' and 'grad' were the scholar and graduate caps, now the ranger hood and musketeer hat.
// cost 0 = the starter piece, owned from the start
export const GEAR: Item[] = [
  g('weapon', 'wooden', 'Wooden sword', 'Every hero starts somewhere.', 0, '🗡️'),
  g('weapon', 'iron', 'Iron sword', 'Solid and sharp.', 150, '⚔️', { bonus: { strength: 2 } }),
  g('weapon', 'bow', 'Longbow', 'Patience and a steady aim.', 350, '🏹', { bonus: { focus: 4 } }),
  g('weapon', 'axe', 'Battle axe', 'Heavy, and it shows.', 350, '🪓', { bonus: { strength: 4 } }),
  g('weapon', 'wand', 'Star wand', 'Sharpens the mind.', 800, '🪄', { bonus: { focus: 6 } }),
  g('weapon', 'trident', 'Sea trident', 'Rules the deep.', 800, '🔱', { bonus: { strength: 6 } }),

  g('shield', 'wooden', 'Wooden shield', 'Better than nothing.', 0, '🛡️', { swatch: '#a97c50' }),
  g('shield', 'iron', 'Iron shield', 'Dented but dependable.', 150, '🛡️', { swatch: '#8a94a6', bonus: { resolve: 2 } }),
  g('shield', 'gold', 'Golden shield', 'Gleams in the sun.', 400, '🛡️', { swatch: '#d4a017', bonus: { resolve: 4 } }),
  g('shield', 'crystal', 'Crystal shield', 'Cold and clear.', 900, '🛡️', { swatch: '#4cc9f0', bonus: { resolve: 7 } }),
  g('shield', 'dragon', 'Dragon shield', 'Forged in dragon fire.', 1500, '🛡️', { swatch: '#e5484d', bonus: { resolve: 10 } }),

  g('armor', 'cloth', 'Cloth tunic', 'Light and plain.', 0, '👕', { swatch: '#7c8aa5' }),
  g('armor', 'leather', 'Leather armor', 'Flexible and tough.', 200, '🥋', { swatch: '#a0693b', bonus: { resolve: 2 } }),
  g('armor', 'chain', 'Chainmail', 'Rings of steel.', 450, '⛓️', { swatch: '#9aa5b1', bonus: { resolve: 4, strength: 1 } }),
  g('armor', 'plate', 'Plate armor', 'A walking fortress.', 900, '🦾', { swatch: '#c9d1d9', bonus: { resolve: 6, strength: 2 } }),
  g('armor', 'dragon', 'Dragon armor', 'Scales that turn any blade.', 1600, '🐉', { swatch: '#c2410c', bonus: { resolve: 8, strength: 3 } }),

  g('costume', 'none', 'Bare head', 'No hat, no problem.', 0, '🙂'),
  g('costume', 'cap', 'Ranger hood', 'Quiet, patient, always on target.', 100, '🏹', { bonus: { focus: 1 } }),
  g('costume', 'grad', 'Musketeer hat', 'All for one, one task at a time.', 200, '🪶', { bonus: { focus: 2 } }),
  g('costume', 'helmet', 'Knight helmet', 'Keeps distractions out.', 300, '🪖', { bonus: { resolve: 1 } }),
  g('costume', 'top', 'Top hat', 'Very distinguished.', 150, '🎩'),
  g('costume', 'pirate', 'Pirate hat', 'Sails through deadlines.', 350, '🏴‍☠️', { bonus: { strength: 2 } }),
  g('costume', 'viking', 'Viking helm', 'Horns up, distractions down.', 500, '🪓', { bonus: { strength: 3 } }),
  g('costume', 'wizard', 'Wizard hat', 'Bends time to your will.', 700, '🧙', { bonus: { focus: 4 } }),
  // Limited editions: only on sale in their season. What you bought stays yours all year.
  g('costume', 'santa', 'Santa hat', 'Winter only. Ho ho focus.', 250, '🎅', { bonus: { focus: 2 }, season: 'winter' }),
  g('costume', 'flower', 'Flower crown', 'Spring only. Fresh and calm.', 250, '🌸', { bonus: { resolve: 2 }, season: 'spring' }),
  g('costume', 'straw', 'Straw hat', 'Summer only. Shade for long sessions.', 250, '👒', { bonus: { focus: 2 }, season: 'summer' }),
  g('costume', 'pumpkin', 'Pumpkin helm', 'Autumn only. Spooky and sturdy.', 250, '🎃', { bonus: { resolve: 2 }, season: 'autumn' }),
  g('costume', 'crown', 'Crown', 'The ruler of your own time.', 800, '👑', { bonus: { focus: 3 } }),
]
