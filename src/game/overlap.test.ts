import { describe, expect, it } from 'vitest'
import type { Session } from '../types'
import { analyzeSessions, computeXp } from './xp'
import { dropsFrom } from './pets'

const MIN = 60_000, T = Date.parse('2026-12-01T09:00:00Z')
const ses = (id: string, start: number, min: number): Session => ({ id, taskId: null, startedAt: start, durationMs: min * MIN, status: 'completed', updatedAt: 0 })
const data = (sessions: Session[]) => ({ sessions, tasks: [], projects: [] })

describe('overlapping sessions pay once (data that already has them)', () => {
  it('an exact duplicate earns nothing and is not a session', () => {
    const r = analyzeSessions([ses('a', T, 25), ses('b', T, 25)])
    expect(r.rows.map((x) => x.minutes)).toEqual([25])
    expect(computeXp(data([ses('a', T, 25), ses('b', T, 25)]), 'UTC', undefined, '2026-12-01').focusMinutes).toBe(25)
  })
  it('a partial overlap only adds the new minutes', () => {
    expect(analyzeSessions([ses('a', T, 60), ses('b', T + 30 * MIN, 60)]).rows.map((x) => x.minutes)).toEqual([60, 30])
  })
  it('a session inside a longer one adds nothing', () => {
    expect(analyzeSessions([ses('a', T, 120), ses('b', T + 10 * MIN, 25), ses('c', T + 130 * MIN, 25)]).rows.map((x) => x.minutes)).toEqual([120, 25])
  })
  it('separate sessions are untouched, and duplicates cannot roll extra pet drops', () => {
    expect(analyzeSessions([ses('a', T, 25), ses('b', T + 30 * MIN, 25)]).rows.map((x) => x.minutes)).toEqual([25, 25])
    const one = Array.from({ length: 40 }, (_, i) => ses(`x${i}`, T + i * 60 * MIN, 25))
    const dup = [...one, ...one.map((x) => ({ ...x, id: `${x.id}-dup` }))]
    expect(dropsFrom(dup, 'UTC').length).toBe(dropsFrom(one, 'UTC').length)
  })
})
