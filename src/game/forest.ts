// The forest: every focus session is a tree. Completed sessions grow by length; an abandoned one withers.
// Derived from the sessions log (which already records abandoned sessions), so it needs no storage of its own.
import { sessionDay, type Data } from '../reports/compute'
import { addDays } from '../time'
import type { Session } from '../types'

import { speciesInSet } from './species'
import type { TreeKind } from './trees'
import { treeGlyph } from './trees'
export type { TreeKind }
export interface Tree { id: string; kind: TreeKind; species: string; emoji: string; minutes: number; label: string }

export function treeFor(s: Session, set = 'default'): Tree {
  const minutes = Math.round(s.durationMs / 60_000)
  const kind: TreeKind = (s.status ?? 'completed') === 'abandoned' ? 'withered'
    : minutes < 15 ? 'sprout' : minutes < 30 ? 'pine' : minutes < 60 ? 'oak' : 'palm'
  const glyph = treeGlyph(kind, set)
  if (kind === 'sprout' || kind === 'withered') return { id: s.id, kind, species: kind, minutes, ...glyph }
  // The default set shows the real species; the themed sets (blossom, autumn, orchard) keep their own glyphs and names, but the 3D shape is still the species.
  const sp = speciesInSet(kind, s.id, set)
  return { id: s.id, kind, species: sp.id, minutes, ...(set === 'default' ? { emoji: sp.emoji, label: sp.name } : glyph) }
}

export interface ForestDay { day: string; trees: Tree[] }

// Newest day first; only days that have trees; at most `days` calendar days back so a huge history stays cheap to draw.
export function forestByDay(data: Data, tz: string, today: string, days = 30, set: string | ((s: Session) => string) = 'default'): ForestDay[] {
  const from = addDays(today, -(days - 1))
  const byDay = new Map<string, Session[]>()
  for (const s of data.sessions) {
    if (s.deleted) continue
    const k = sessionDay(s, tz)
    if (k >= from && k <= today) (byDay.get(k) ?? byDay.set(k, []).get(k)!).push(s)
  }
  return [...byDay.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .map(([day, ss]) => ({ day, trees: ss.sort((a, b) => a.startedAt - b.startedAt).map((x) => treeFor(x, typeof set === 'function' ? set(x) : set)) }))
}

export function forestStats(data: Data) {
  let grown = 0, withered = 0
  for (const s of data.sessions) { if (s.deleted) continue; if ((s.status ?? 'completed') === 'completed') grown++; else withered++ }
  return { grown, withered, health: grown + withered ? grown / (grown + withered) : null }
}

// A growing sapling shown on the timer while you focus: 🌱 → 🌿 → 🌲.
export const growthEmoji = (progress: number, set = 'default') => (progress < 1 / 3 ? '🌱' : progress < 2 / 3 ? '🌿' : treeGlyph('pine', set).emoji)
