import { beforeEach, describe, expect, it, vi } from 'vitest'
import { alarmNotes } from '../sound'
import { migrate, serialize, useStore } from '../store'
import type { Session, Unlock } from '../types'
import { forestByDay, growthEmoji, treeFor } from './forest'
import { TREE_SETS, treeGlyph } from './trees'
import { CATALOG, CATEGORIES, DEFAULT_KEY, effectiveKey, emojiFor, equippedKeys, isOwned, itemFor, spendableXp, spentXp } from './unlocks'
import { gameFor } from './useGame'
// These tests are about spending rules; the Long Road's landmark rewards are tested in journey.test.ts.
vi.mock('./journey', async (orig) => ({ ...(await orig<typeof import('./journey')>()), journeyGold: () => 0, journeyXp: () => 0, relicsFound: () => ({ found: [], bonus: { strength: 0, focus: 0, resolve: 0 } }) }))

const MIN = 60_000, DAY = 86_400_000
const s = () => useStore.getState()
const u = (id: string, cost: number, o: Partial<Unlock> = {}): Unlock => ({ id, cost, updatedAt: 1, ...o })

// N finished 25-minute sessions, a day apart (so no combo bonus): exactly 25 XP each.
const give = (n: number) => {
  const base = new Date(Date.now() - 100 * DAY).setHours(12, 30, 0, 0) // midday: no "before 9" / "after 18" quests fire
  const sessions: Session[] = Array.from({ length: n }, (_, i) => ({ id: `x${i}`, taskId: null, startedAt: base + i * DAY, durationMs: 25 * MIN, status: 'completed', updatedAt: 1 }))
  useStore.setState({ sessions })
}
const total = () => gameFor(s()).xp.total

beforeEach(() => { s().resetData(); useStore.setState({ settings: { ...s().settings, accent: 'default', alarmSound: 'beep', treeSet: 'default' } }) })

describe('catalog', () => {
  it('has unique ids of the form category-key', () => {
    expect(new Set(CATALOG.map((i) => i.id)).size).toBe(CATALOG.length)
    for (const i of CATALOG) expect(i.id).toBe(`${i.category}-${i.key}`)
  })
  it('each category has exactly one free default, and it is the default key', () => {
    for (const c of CATEGORIES) {
      const free = CATALOG.filter((i) => i.category === c.id && i.cost === 0)
      expect(free.map((i) => i.key), c.id).toEqual([DEFAULT_KEY[c.id]])
    }
    expect(CATALOG.filter((i) => i.cost > 0).every((i) => Number.isInteger(i.cost) && i.cost >= 100)).toBe(true)
  })
  it('every sound has notes and every tree set has all four kinds', () => {
    for (const i of CATALOG.filter((x) => x.category === 'sound')) expect(alarmNotes(i.key).length, i.key).toBeGreaterThan(0)
    for (const i of CATALOG.filter((x) => x.category === 'trees')) for (const k of ['sprout', 'pine', 'oak', 'palm'] as const) expect(TREE_SETS[i.key][k].emoji, `${i.key}/${k}`).toBeTruthy()
  })
  // (that every colour theme really has CSS is checked in the browser test, against the real computed colours)
})

describe('balance', () => {
  it('spent is the sum of the prices PAID, ignoring deleted records', () => {
    expect(spentXp([u('sound-chime', 100), u('theme-ocean', 150), u('x', 999, { deleted: true })])).toBe(250)
  })
  it('the stored price wins over the current catalog price', () => expect(spentXp([u('sound-chime', 999)])).toBe(999))
  it('spendable never goes negative', () => expect(spendableXp(100, [u('a', 500)])).toBe(0))
  it('free items are always owned; paid ones only when bought', () => {
    expect(isOwned(itemFor('theme', 'default')!, [])).toBe(true)
    expect(isOwned(itemFor('theme', 'ocean')!, [])).toBe(false)
    expect(isOwned(itemFor('theme', 'ocean')!, [u('theme-ocean', 150)])).toBe(true)
  })
  it('an equipped item that is not owned falls back to the default (settings can arrive before the purchase does)', () => {
    expect(effectiveKey('theme', 'ocean', [])).toBe('default')
    expect(effectiveKey('sound', 'chime', [])).toBe('beep')
    expect(effectiveKey('trees', 'nonsense', [])).toBe('default')
    expect(effectiveKey('theme', 'ocean', [u('theme-ocean', 150)])).toBe('ocean')
    expect(equippedKeys({ ...s().settings, accent: 'grape', alarmSound: 'bell', treeSet: 'autumn' }, [u('sound-bell', 100)])).toMatchObject({ theme: 'default', sound: 'bell', trees: 'default' })
  })
})

describe('buying and equipping', () => {
  it('refuses when you cannot afford it, and records nothing', () => {
    give(3) // 75 XP
    expect(s().buyUnlock('sound-chime')).toBe(false)
    expect(s().unlocks).toHaveLength(0); expect(Object.keys(s().dirty).some((k) => k.startsWith('unlock:'))).toBe(false)
  })
  it('spends XP, marks the purchase for sync, and never lowers the level', () => {
    give(8) // 200 XP -> level 2
    const before = { xp: total(), level: gameFor(s()).level.level }
    expect(s().buyUnlock('sound-chime')).toBe(true)
    expect(s().unlocks).toMatchObject([{ id: 'sound-chime', cost: 100 }])
    expect(s().dirty['unlock:sound-chime']).toBe(true)
    const after = gameFor(s())
    expect(after.xp.total).toBe(before.xp); expect(after.level.level).toBe(before.level) // level comes from TOTAL xp
    expect(after.spendable).toBe(100)
  })
  it('cannot buy twice, buy a free item, or buy something that does not exist', () => {
    give(20)
    expect(s().buyUnlock('sound-chime')).toBe(true)
    expect([s().buyUnlock('sound-chime'), s().buyUnlock('sound-beep'), s().buyUnlock('nope')]).toEqual([false, false, false])
    expect(s().unlocks).toHaveLength(1)
  })
  it('cannot spend the same XP twice', () => {
    give(8) // 200 XP
    expect(s().buyUnlock('theme-ocean')).toBe(true) // 150 -> 50 left
    expect(s().buyUnlock('sound-chime')).toBe(false)
  })
  it('equip works only for owned items, and syncs as a preference', () => {
    give(8)
    s().equip('theme', 'ocean'); expect(s().settings.accent).toBe('default') // not owned
    s().buyUnlock('theme-ocean'); s().equip('theme', 'ocean')
    expect(s().settings.accent).toBe('ocean'); expect(s().dirty['prefs:main']).toBe(true)
    expect(serialize(s(), 'prefs:main')!.data).toMatchObject({ accent: 'ocean' })
    s().equip('theme', 'default'); expect(s().settings.accent).toBe('default') // free items can always be re-equipped
  })
  it('sign-out clears purchases', () => { give(8); s().buyUnlock('sound-chime'); s().resetData(); expect(s().unlocks).toEqual([]) })
})

describe('sync across devices', () => {
  const asDevice = (sessions: Session[]) => { s().resetData(); useStore.setState({ sessions }) }

  it('a purchase on one device appears on the other', () => {
    give(8); const sessions = s().sessions
    s().buyUnlock('sound-chime')
    const change = serialize(s(), 'unlock:sound-chime')!
    expect(change).toMatchObject({ kind: 'unlock', id: 'sound-chime', data: { cost: 100 }, deleted: false })

    asDevice(sessions)
    expect(s().unlocks).toHaveLength(0)
    s().applyRemote([change], 1)
    expect(isOwned(itemFor('sound', 'chime')!, s().unlocks)).toBe(true)
    expect(gameFor(s()).spendable).toBe(100) // the same balance on both devices
  })

  it('buying the same item on two devices is ONE purchase, not two', () => {
    give(8); const sessions = s().sessions
    s().buyUnlock('sound-chime'); const fromA = serialize(s(), 'unlock:sound-chime')!
    asDevice(sessions); s().buyUnlock('sound-chime'); const fromB = serialize(s(), 'unlock:sound-chime')!
    s().applyRemote([fromA], 1) // B receives A's copy of the same purchase
    expect(s().unlocks).toHaveLength(1)
    expect(spentXp(s().unlocks)).toBe(100) // charged once
    s().applyRemote([fromB], 2); expect(s().unlocks).toHaveLength(1)
  })

  it('different purchases on two devices both survive the merge', () => {
    give(12); const sessions = s().sessions // 300 XP
    s().buyUnlock('sound-chime'); const a = serialize(s(), 'unlock:sound-chime')!
    asDevice(sessions); s().buyUnlock('theme-ocean'); const b = serialize(s(), 'unlock:theme-ocean')!
    s().applyRemote([a], 1)
    expect(s().unlocks.map((x) => x.id).sort()).toEqual(['sound-chime', 'theme-ocean'])
    expect(gameFor(s()).spendable).toBe(300 - 250)
    expect(b.data).toMatchObject({ cost: 150 })
  })

  it('concurrent offline purchases that together exceed the XP never go negative or crash', () => {
    give(8); const sessions = s().sessions // 200 XP: each device alone can afford 150
    s().buyUnlock('theme-ocean'); const a = serialize(s(), 'unlock:theme-ocean')!
    asDevice(sessions); s().buyUnlock('theme-emerald')
    s().applyRemote([a], 1)
    expect(s().unlocks).toHaveLength(2)
    const g = gameFor(s())
    expect(g.spendable).toBe(0) // clamped
    expect(g.level.level).toBe(2) // and the level is untouched
  })

  it('syncs an unlock whose id will be used as a record key', () => {
    give(8); s().buyUnlock('trees-blossom') // 200
    expect(serialize(s(), 'unlock:trees-blossom')).toMatchObject({ kind: 'unlock', id: 'trees-blossom' })
  })

  it('upgrading old saved data adds an empty purchase list', () => {
    expect((migrate({ tasks: [], sessions: [], projects: [], settings: {} }, 4) as { unlocks: unknown[] }).unlocks).toEqual([])
  })
})

describe('what the rewards change', () => {
  it('alarm sounds: well-formed notes, and each sound is distinct', () => {
    for (const k of ['beep', 'chime', 'bell', 'marimba', 'whatever']) {
      for (const n of alarmNotes(k)) { expect(n.at).toBeGreaterThanOrEqual(0); expect(n.length).toBeGreaterThan(0); expect(n.gain).toBeGreaterThan(0); expect(n.gain).toBeLessThanOrEqual(0.3) }
    }
    expect(alarmNotes('beep')).toHaveLength(3); expect(alarmNotes('chime')).toHaveLength(2); expect(alarmNotes('marimba')).toHaveLength(4)
    expect(alarmNotes('bell').length).toBeGreaterThan(1) // a fundamental plus partials
    expect(alarmNotes('whatever')).toEqual(alarmNotes('beep')) // unknown falls back to the default
    const marimba = alarmNotes('marimba').map((n) => n.freq); expect([...marimba].sort((a, b) => a - b)).toEqual(marimba) // rising
    expect(new Set(['beep', 'chime', 'bell', 'marimba'].map((k) => JSON.stringify(alarmNotes(k)))).size).toBe(4)
  })

  it('tree sets redraw the same trees, and the default set is unchanged', () => {
    const sess: Session = { id: 't', taskId: null, startedAt: Date.parse('2026-05-11T09:00:00Z'), durationMs: 45 * MIN, status: 'completed', updatedAt: 0 }
    expect(treeFor(sess).emoji).toBe('🌳') // default: oak
    expect(treeFor(sess, 'blossom')).toMatchObject({ kind: 'oak', emoji: '🌸', label: 'Cherry blossom' })
    expect(treeFor({ ...sess, status: 'abandoned' }, 'autumn')).toMatchObject({ kind: 'withered', emoji: '🥀' }) // withered is always withered
    expect(treeGlyph('palm', 'orchard').emoji).toBe('🍇')
    expect(treeGlyph('pine', 'does-not-exist').emoji).toBe('🌲') // unknown set -> default
  })

  it('the growing sapling and the forest use the equipped set', () => {
    expect(growthEmoji(0.9, 'blossom')).toBe('🌷'); expect(growthEmoji(0.9)).toBe('🌲'); expect(growthEmoji(0.1, 'blossom')).toBe('🌱')
    const d = { sessions: [{ id: 'a', taskId: null, startedAt: Date.parse('2026-05-12T09:00:00Z'), durationMs: 25 * MIN, status: 'completed' as const, updatedAt: 0 }], tasks: [], projects: [] }
    expect(forestByDay(d, 'UTC', '2026-05-13', 30, 'orchard')[0].trees[0].emoji).toBe('🍎')
  })

  it('emojiFor respects ownership (an unowned equipped set is not shown)', () => {
    expect(emojiFor('oak', { treeSet: 'blossom' }, [])).toBe('🌳')
    expect(emojiFor('oak', { treeSet: 'blossom' }, [u('trees-blossom', 200)])).toBe('🌸')
  })
})
