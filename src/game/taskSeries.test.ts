import { describe, expect, it } from 'vitest'
import type { Task } from '../types'
import { dayFactsMap } from './quests'
import { computeXp, XP } from './xp'
import { goldEarned } from './hero'
import { features } from './achievements'
import { rewardedTasks, seriesOf } from './taskSeries'

const task = (id: string, doneAt: string): Task => ({ id, title: id, projectId: 'inbox', estimate: 1, priority: 0, dueDate: null, completed: true, completedAt: Date.parse(doneAt), createdAt: 0, updatedAt: 0 })

describe('repeating tasks pay once per day', () => {
  it('names the whole chain by its base id', () => expect(seriesOf({ id: 'a:next:2026-12-19' })).toBe('a'))
  it('ticking a chain ten times in one day earns one reward', () => {
    const chain = [task('a', '2026-12-10T08:00:00Z'), ...Array.from({ length: 9 }, (_, i) => task(`a:next:2026-12-${11 + i}`, `2026-12-10T08:0${i + 1}:00Z`))]
    expect(rewardedTasks(chain, 'UTC')).toHaveLength(1)
    expect(dayFactsMap({ sessions: [], tasks: chain, projects: [] }, 'UTC').get('2026-12-10')!.tasksDone).toBe(1)
  })
  it('the same chain on another day, and other tasks, still count', () => {
    const t = [task('a', '2026-12-10T08:00:00Z'), task('a:next:2026-12-11', '2026-12-11T08:00:00Z'), task('b', '2026-12-10T09:00:00Z'), task('b2', '2026-12-10T09:30:00Z')]
    expect(rewardedTasks(t, 'UTC')).toHaveLength(4)
  })
  it('ignores deleted and open tasks', () => {
    expect(rewardedTasks([{ ...task('a', '2026-12-10T08:00:00Z'), deleted: true }, { ...task('b', '2026-12-10T08:00:00Z'), completed: false }], 'UTC')).toHaveLength(0)
  })
  it('XP, gold and achievements pay once too (the core formula, not just quests)', () => {
    const chain = [task('a', '2026-12-10T08:00:00Z'), ...Array.from({ length: 7 }, (_, i) => task(`a:next:2026-12-${11 + i}`, `2026-12-10T08:0${i + 1}:00Z`))]
    const d = { sessions: [], tasks: chain, projects: [] }
    const x = computeXp(d, 'UTC', undefined, '2026-12-10')
    expect([x.tasksDone, x.tasks, x.total]).toEqual([1, XP.taskDone, XP.taskDone])
    expect(goldEarned(x)).toBe(goldEarned({ focusMinutes: 0, tasksDone: 1, goalDays: 0 }))
    expect(features(d, 'UTC', undefined, '2026-12-10').tasksDone).toBe(1)
  })
  it('a completed task with no date is kept, never silently dropped', () => {
    expect(rewardedTasks([{ ...task('old', '2026-12-10T08:00:00Z'), completedAt: null }], 'UTC')).toHaveLength(1)
  })
})
