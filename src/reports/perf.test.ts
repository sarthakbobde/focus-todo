import { describe, expect, it } from 'vitest'
import { autoBucket, byHour, distribution, efficiency, heatmap, kpi, period, streaks, timeline, trend, type Data } from './compute'
import { dayKey } from '../time'

// How slow are reports for an extreme history? ~50,000 sessions = 20 a day for 7 years.
// Decides whether server-side rollups are needed (they are not, if this stays well under a frame budget or two).
function bigData(n: number): Data {
  const now = Date.parse('2026-05-13T12:00:00Z'), span = 7 * 365 * 86_400_000
  let r = 42; const rnd = () => (r = (r * 1664525 + 1013904223) % 4294967296) / 4294967296
  return {
    projects: [{ id: 'inbox', name: 'Inbox', updatedAt: 0 }, { id: 'w', name: 'Work', updatedAt: 0 }],
    tasks: Array.from({ length: 2000 }, (_, i) => ({ id: `t${i}`, title: `Task ${i}`, projectId: i % 2 ? 'w' : 'inbox', estimate: 3, priority: 0 as const, dueDate: null, completed: i % 3 === 0, completedAt: i % 3 === 0 ? now - rnd() * span : null, createdAt: 0, updatedAt: 0 })),
    sessions: Array.from({ length: n }, (_, i) => ({ id: `s${i}`, taskId: `t${Math.floor(rnd() * 2000)}`, startedAt: now - rnd() * span, durationMs: 1_500_000, status: 'completed' as const, updatedAt: 0 })),
  }
}

describe('report performance on a very heavy history', () => {
  const data = bigData(50_000), tz = 'America/New_York', today = dayKey(Date.parse('2026-05-13T12:00:00Z'), tz)
  const range = { from: '2025-05-14', to: today }

  it('computes the whole Reports page quickly enough to run on the main thread', () => {
    const t0 = performance.now()
    for (const p of ['today', 'week', 'month'] as const) { const { current, previous } = period(p, today); kpi(data, tz, current); kpi(data, tz, previous) }
    kpi(data, tz, { from: '0000-01-01', to: today })
    trend(data, tz, range, autoBucket(range)); distribution(data, tz, range, 'project'); distribution(data, tz, range, 'task')
    timeline(data, tz, today); heatmap(data, tz, today); byHour(data, tz, range); streaks(data, tz, today); efficiency(data)
    const ms = performance.now() - t0
    console.log(`full Reports computation over ${data.sessions.length} sessions: ${ms.toFixed(0)} ms`)
    expect(ms).toBeLessThan(1000) // CI-safe ceiling. Before caching Intl formatters and per-session days this took ~63 s
  })
})
