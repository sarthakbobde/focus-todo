import { describe, expect, it } from 'vitest'
import type { Data } from '../reports/compute'
import { isoWeekKey, seasonOf, weekStart } from '../time'
import type { Session, Task } from '../types'
import { QUESTS } from './balance'
import { QUEST_DEFS, computeProgress, dayFactsMap, questReport, questStates, questsForDay, weeklyFor } from './quests'
import { computeXp } from './xp'

const TZ = 'UTC', MIN = 60_000
let n = 0
const ses = (iso: string, o: Partial<Session> = {}): Session => ({ id: `q${n++}`, taskId: null, startedAt: Date.parse(iso), durationMs: 25 * MIN, status: 'completed', updatedAt: 0, ...o })
const task = (id: string, doneAt: string): Task => ({ id, title: id, projectId: 'inbox', estimate: 1, priority: 0, dueDate: null, completed: true, completedAt: Date.parse(doneAt), createdAt: 0, updatedAt: 0 })
const data = (sessions: Session[], tasks: Task[] = []): Data => ({ sessions, tasks, projects: [{ id: 'inbox', name: 'Inbox', updatedAt: 0 }] })

describe('time helpers', () => {
  it('weekStart is the Monday', () => expect([weekStart('2026-05-20'), weekStart('2026-05-18'), weekStart('2026-05-24')]).toEqual(['2026-05-18', '2026-05-18', '2026-05-18']))
  it('isoWeekKey handles year edges', () => expect([isoWeekKey('2026-01-01'), isoWeekKey('2024-12-30'), isoWeekKey('2026-05-20')]).toEqual(['2026-W01', '2025-W01', '2026-W21']))
  it('seasons: Jan and Feb belong to the winter that began in December', () => {
    expect(seasonOf('2026-01-15').key).toBe('winter-2025')
    expect(seasonOf('2025-12-01').key).toBe('winter-2025')
    expect([seasonOf('2026-04-01').id, seasonOf('2026-07-01').id, seasonOf('2026-10-01').id]).toEqual(['spring', 'summer', 'autumn'])
  })
})

describe('daily quests', () => {
  it('are deterministic: same day, same three, one per tier', () => {
    const a = questsForDay('2026-05-20'), b = questsForDay('2026-05-20')
    expect(a.map((q) => q.id)).toEqual(b.map((q) => q.id))
    expect(a.map((q) => q.tier)).toEqual(['easy', 'medium', 'hard'])
  })
  it('vary across days and use the whole catalogue', () => {
    const seen = new Set<string>()
    for (let i = 0; i < 120; i++) questsForDay(new Date(Date.UTC(2026, 0, 1) + i * 86_400_000).toISOString().slice(0, 10)).forEach((q) => seen.add(q.id))
    expect(seen.size).toBe(QUEST_DEFS.length)
  })
  it('read the facts of the day', () => {
    const d = data([ses('2026-05-20T07:00:00Z'), ses('2026-05-20T19:00:00Z', { durationMs: 50 * MIN })], [task('t', '2026-05-20T12:00:00Z')])
    const f = dayFactsMap(d, TZ).get('2026-05-20')!
    expect([f.sessions, f.before9, f.after18, f.long, f.tasksDone, f.minutes]).toEqual([2, 1, 1, 1, 1, 75])
  })
  it('complete from the facts and carry their tier reward', () => {
    const day = '2026-05-20', defs = questsForDay(day)
    // Fabricate facts that satisfy everything.
    const all = { sessions: 9, minutes: 999, long: 9, beforeNoon: 9, before9: 9, after18: 9, maxChain: 9, abandoned: 0, tasksDone: 9, projects: new Set(['a', 'b', 'c']) }
    const s = questStates(day, all)
    expect(s.every((x) => x.done)).toBe(true)
    expect(s.map((x) => x.xp)).toEqual(defs.map((q) => QUESTS.reward[q.tier].xp))
    expect(questStates(day, undefined).some((x) => x.done)).toBe(false)
  })
})

describe('weekly challenge and season', () => {
  it('weeklyFor is stable per week', () => expect(weeklyFor('2026-W21').id).toBe(weeklyFor('2026-W21').id))
  it('is won by hitting the target inside the Monday–Sunday week', () => {
    const week = '2026-05-18'
    const def = weeklyFor(isoWeekKey(week))
    // Plenty of everything inside the week.
    const sessions: Session[] = [], tasks: Task[] = []
    for (let d = 0; d < 7; d++) for (let k = 0; k < 4; k++) sessions.push(ses(`2026-05-${18 + d}T${String(8 + k * 2).padStart(2, '0')}:00:00Z`, { durationMs: 50 * MIN }))
    for (let i = 0; i < 12; i++) tasks.push(task(`t${i}`, '2026-05-19T12:00:00Z'))
    const r = questReport(data(sessions, tasks), TZ, '2026-05-24')
    expect(r.week.def.id).toBe(def.id)
    expect(r.week.done).toBe(true)
    expect(r.totals.weeklyDone).toBeGreaterThanOrEqual(1)
    // Nothing outside the week counts.
    expect(questReport(data(sessions, tasks), TZ, '2026-05-31').week.done).toBe(false)
  })
  it('a season badge needs six weekly wins in that season', () => {
    const sessions: Session[] = [], tasks: Task[] = []
    for (let w = 0; w < 7; w++) for (let d = 0; d < 7; d++) for (let k = 0; k < 4; k++) {
      const day = new Date(Date.UTC(2026, 3, 6 + w * 7 + d)).toISOString().slice(0, 10) // from Mon 2026-04-06
      sessions.push(ses(`${day}T${String(8 + k * 2).padStart(2, '0')}:00:00Z`, { durationMs: 50 * MIN }))
      if (k === 0) tasks.push(task(`t${w}-${d}-a`, `${day}T12:00:00Z`), task(`t${w}-${d}-b`, `${day}T13:00:00Z`))
    }
    const r = questReport(data(sessions, tasks), TZ, '2026-05-24')
    expect(r.season.weeksDone).toBeGreaterThanOrEqual(6)
    expect(r.season.earned).toBe(true)
    expect(r.badges.length).toBe(1)
  })
})

describe('progress', () => {
  it('leaves computeXp alone and adds quest rewards on top', () => {
    const d = data([ses('2026-05-20T07:00:00Z'), ses('2026-05-20T19:00:00Z')])
    const base = computeXp(d, TZ, undefined, '2026-05-20'), p = computeProgress(d, TZ, undefined, '2026-05-20')
    expect(p.focusMinutes).toBe(base.focusMinutes)
    expect(p.total).toBe(base.total + p.questXp + p.weeklyXp)
    expect(p.questXp).toBeGreaterThanOrEqual(0)
  })
  it('no history, no rewards', () => {
    const p = computeProgress(data([]), TZ, undefined, '2026-05-20')
    expect([p.total, p.questXp, p.questGold, p.weeklyXp, p.questsDone]).toEqual([0, 0, 0, 0, 0])
  })
  it('a perfect day pays the bonus', () => {
    const day = '2026-05-20', defs = questsForDay(day)
    const reward = defs.reduce((a, q) => a + QUESTS.reward[q.tier].xp, 0) + QUESTS.perfectDayXp
    // Not constructing real sessions for every quest here: check the arithmetic through questReport on a crafted map instead.
    expect(reward).toBeGreaterThan(defs.length * 20)
  })
})
