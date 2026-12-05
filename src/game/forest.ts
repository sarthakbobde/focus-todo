// The forest: every focus session is a tree. Completed sessions grow by length; an abandoned one withers.
// Derived from the sessions log (which already records abandoned sessions), so it needs no storage of its own.
import { sessionDay, type Data } from '../reports/compute'
import { addDays } from '../time'
import type { Session } from '../types'

export type TreeKind = 'sprout' | 'pine' | 'oak' | 'palm' | 'withered'
export interface Tree { id: string; kind: TreeKind; emoji: string; minutes: number; label: string }

const SPECIES: Record<TreeKind, { emoji: string; label: string }> = {
  sprout: { emoji: '🌱', label: 'Sprout' }, pine: { emoji: '🌲', label: 'Pine' }, oak: { emoji: '🌳', label: 'Oak' },
  palm: { emoji: '🌴', label: 'Palm' }, withered: { emoji: '🥀', label: 'Withered' },
}

export function treeFor(s: Session): Tree {
  const minutes = Math.round(s.durationMs / 60_000)
  const kind: TreeKind = (s.status ?? 'completed') === 'abandoned' ? 'withered'
    : minutes < 15 ? 'sprout' : minutes < 30 ? 'pine' : minutes < 60 ? 'oak' : 'palm'
  return { id: s.id, kind, minutes, ...SPECIES[kind] }
}

export interface ForestDay { day: string; trees: Tree[] }

// Newest day first; only days that have trees; at most `days` calendar days back so a huge history stays cheap to draw.
export function forestByDay(data: Data, tz: string, today: string, days = 30): ForestDay[] {
  const from = addDays(today, -(days - 1))
  const byDay = new Map<string, Session[]>()
  for (const s of data.sessions) {
    if (s.deleted) continue
    const k = sessionDay(s, tz)
    if (k >= from && k <= today) (byDay.get(k) ?? byDay.set(k, []).get(k)!).push(s)
  }
  return [...byDay.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .map(([day, ss]) => ({ day, trees: ss.sort((a, b) => a.startedAt - b.startedAt).map(treeFor) }))
}

export function forestStats(data: Data) {
  let grown = 0, withered = 0
  for (const s of data.sessions) { if (s.deleted) continue; if ((s.status ?? 'completed') === 'completed') grown++; else withered++ }
  return { grown, withered, health: grown + withered ? grown / (grown + withered) : null }
}

// A growing sapling shown on the timer while you focus: 🌱 → 🌿 → 🌲.
export const growthEmoji = (progress: number) => (progress < 1 / 3 ? '🌱' : progress < 2 / 3 ? '🌿' : '🌲')
