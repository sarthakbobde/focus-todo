import type { Task } from '../types'
import { dayKey } from '../time'

/** A repeating task is a chain of copies (`abc`, `abc:next:2026-12-20`, …). Ticking one creates the next, so without a rule
 *  you could tick the chain over and over and be paid for each copy. The base id names the whole chain. */
export const seriesOf = (t: Pick<Task, 'id'>): string => t.id.split(':next:')[0]

/** The completed tasks that earn rewards: at most ONE per series per day (the first tick of that day).
 *  Rewards are derived, so this also corrects ticks made before the rule existed, and merges from other devices. */
export function rewardedTasks(tasks: readonly Task[], tz: string): Task[] {
  const done = tasks.filter((t) => !t.deleted && t.completed).sort((a, b) => (a.completedAt ?? 0) - (b.completedAt ?? 0))
  const seen = new Set<string>()
  const out: Task[] = []
  for (const t of done) {
    if (t.completedAt == null) { out.push(t); continue } // no date to dedupe by (very old data): keep, never silently drop earned rewards
    const key = `${seriesOf(t)}|${dayKey(t.completedAt, tz)}`
    if (seen.has(key)) continue
    seen.add(key); out.push(t)
  }
  return out
}
