import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildSheets } from './export/build'
import { NOTES_MAX, SUBTASKS_MAX, SUBTASK_TITLE_MAX, clampSubtasks, progress, removeSubtask, toggleSubtask, withSubtask } from './taskDetails'
import { useStore } from './store'
import type { Subtask } from './types'

const s = () => useStore.getState()
const T0 = Date.parse('2026-05-01T10:00:00Z')
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(T0); s().resetData() })
afterEach(() => vi.useRealTimers())
const newTask = (title = 't') => { s().addTask({ title, projectId: 'inbox', estimate: 1 }); return s().tasks.at(-1)! }
const sub = (id: string, title = id, done = false): Subtask => ({ id, title, done })

describe('checklist helpers', () => {
  it('adds, toggles, removes and counts', () => {
    let l = withSubtask([], '  buy milk ', 'a'); l = withSubtask(l, 'call mum', 'b')
    expect(l.map((x) => x.title)).toEqual(['buy milk', 'call mum']); expect(progress(l)).toEqual({ done: 0, total: 2 })
    l = toggleSubtask(l, 'a'); expect(progress(l)).toEqual({ done: 1, total: 2 }); expect(removeSubtask(l, 'a')).toHaveLength(1); expect(progress(undefined)).toEqual({ done: 0, total: 0 })
  })
  it('ignores blank items and refuses a 51st', () => {
    expect(withSubtask([], '   ', 'x')).toEqual([])
    const full = Array.from({ length: SUBTASKS_MAX }, (_, i) => sub(`i${i}`)); expect(withSubtask(full, 'one more', 'z')).toBe(full)
  })
  it('clamps lists and titles to the limits', () => {
    expect(clampSubtasks(Array.from({ length: 80 }, (_, i) => sub(`i${i}`)))).toHaveLength(SUBTASKS_MAX)
    expect(clampSubtasks([sub('a', 'x'.repeat(500)), sub('b', '   ')])).toEqual([{ id: 'a', title: 'x'.repeat(SUBTASK_TITLE_MAX), done: false }])
  })
})

describe('updateTask', () => {
  it('saves notes and a checklist on the task, bumps updatedAt and marks it for sync', () => {
    const t = newTask(); vi.setSystemTime(T0 + 1000)
    s().updateTask(t.id, { notes: 'remember the receipts', subtasks: [sub('a', 'one'), sub('b', 'two', true)] })
    const u = s().tasks[0]
    expect(u.notes).toBe('remember the receipts'); expect(progress(u.subtasks)).toEqual({ done: 1, total: 2 }); expect(u.updatedAt).toBeGreaterThan(t.updatedAt); expect(s().dirty[`task:${t.id}`]).toBe(true)
  })
  it('keeps notes under 10,000 characters and removes empty fields entirely', () => {
    const t = newTask(); s().updateTask(t.id, { notes: 'n'.repeat(NOTES_MAX + 500) }); expect(s().tasks[0].notes).toHaveLength(NOTES_MAX)
    s().updateTask(t.id, { notes: '', subtasks: [] }); expect('notes' in s().tasks[0]).toBe(false); expect('subtasks' in s().tasks[0]).toBe(false)
  })
  it('renames but never to blank, and leaves deleted tasks alone', () => {
    const t = newTask('old'); s().updateTask(t.id, { title: '  new  ' }); expect(s().tasks[0].title).toBe('new'); s().updateTask(t.id, { title: '   ' }); expect(s().tasks[0].title).toBe('new')
    s().removeTask(t.id); const before = s().tasks[0]; s().updateTask(t.id, { notes: 'x' }); expect(s().tasks[0]).toEqual(before)
  })
  it('a repeating task starts its next round with an unchecked checklist', () => {
    s().addTask({ title: 'daily', projectId: 'inbox', estimate: 1, dueDate: '2026-05-01', repeat: 'daily' }); const t = s().tasks[0]
    s().updateTask(t.id, { subtasks: [sub('a', 'one', true), sub('b', 'two', true)], notes: 'keep me' }); s().toggleTask(t.id)
    const next = s().tasks.find((x) => x.id !== t.id)!
    expect(next.dueDate).toBe('2026-05-02'); expect(next.subtasks!.every((x) => !x.done)).toBe(true); expect(next.subtasks).toHaveLength(2); expect(next.notes).toBe('keep me')
    expect(s().tasks.find((x) => x.id === t.id)!.subtasks!.every((x) => x.done)).toBe(true) // the finished one keeps its ticks
  })
})

describe('sync and export', () => {
  it('notes and checklist arrive intact from another device, and the later write wins as one unit', () => {
    const t = newTask(); const remote = { ...t, notes: 'from phone', subtasks: [sub('p', 'phone item')], updatedAt: T0 + 5000 }
    s().applyRemote([{ kind: 'task', id: t.id, data: remote as never, updatedAt: remote.updatedAt, deleted: false }] as never, 1)
    expect(s().tasks[0].notes).toBe('from phone'); expect(s().tasks[0].subtasks).toEqual([sub('p', 'phone item')])
    s().applyRemote([{ kind: 'task', id: t.id, data: { ...remote, notes: 'stale', subtasks: [] } as never, updatedAt: T0 + 1000, deleted: false }] as never, 2) // older: ignored
    expect(s().tasks[0].notes).toBe('from phone')
  })
  it('the Tasks sheet reports sub-tasks done, the total and the notes', () => {
    const t = { ...newTask('with list'), notes: '=1+1', subtasks: [sub('a', 'x', true), sub('b', 'y'), sub('c', 'z')] }
    const sheets = buildSheets({ data: { tasks: [t], sessions: [], projects: [{ id: 'inbox', name: 'Inbox', updatedAt: 0 }] }, tz: 'UTC', range: { from: '2026-05-01', to: '2026-05-02' }, projectId: 'all', today: '2026-05-02' })
    const sheet = sheets.find((x) => x.name === 'Tasks')!, cols = sheet.columns.map((c) => c.header)
    const row = sheet.rows[0]
    expect(row[cols.indexOf('Sub-tasks done')]).toBe(1); expect(row[cols.indexOf('Sub-tasks total')]).toBe(3); expect(row[cols.indexOf('Notes')]).toBe('=1+1')
  })
})
