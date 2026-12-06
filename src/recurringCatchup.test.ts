import { beforeEach, describe, expect, it } from 'vitest'
import { useStore } from './store'
import { addDays, dayKey } from './time'

const s = () => useStore.getState()
beforeEach(() => s().resetData())

describe('ticking an overdue recurring task', () => {
  it('brings it back after today, once, instead of once per missed day', () => {
    const today = dayKey(Date.now(), s().settings.timeZone)
    s().addTask({ title: 'DSA', projectId: 'inbox', estimate: 1, priority: 0, dueDate: addDays(today, -9), repeat: 'daily' })
    const id = s().tasks[0].id
    s().toggleTask(id)
    const open = s().tasks.filter((t) => !t.completed)
    expect(open).toHaveLength(1); expect(open[0].dueDate).toBe(addDays(today, 1)); expect(s().tasks.filter((t) => t.completed)).toHaveLength(1)
  })
  it('still returns the next day for a task due today', () => {
    const today = dayKey(Date.now(), s().settings.timeZone)
    s().addTask({ title: 'Stretch', projectId: 'inbox', estimate: 1, priority: 0, dueDate: today, repeat: 'daily' })
    s().toggleTask(s().tasks[0].id)
    expect(s().tasks.find((t) => !t.completed)!.dueDate).toBe(addDays(today, 1))
  })
  it('un-ticking takes the next copy back, and ticking again brings it back once', () => {
    const today = dayKey(Date.now(), s().settings.timeZone)
    s().addTask({ title: 'Read', projectId: 'inbox', estimate: 1, priority: 0, dueDate: today, repeat: 'daily' })
    const id = s().tasks[0].id
    const live = () => s().tasks.filter((t) => !t.deleted)
    s().toggleTask(id); expect(live()).toHaveLength(2)
    s().toggleTask(id); expect(live()).toHaveLength(1); expect(live()[0].completed).toBe(false)
    s().toggleTask(id); expect(live()).toHaveLength(2); expect(live().filter((t) => !t.completed)).toHaveLength(1)
  })
})
