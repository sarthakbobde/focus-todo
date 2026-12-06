import { describe, expect, it } from 'vitest'
import { backupFilename, makeBackup, mergeBackup, parseBackup, type Source } from './backup'
import { DEFAULTS } from './store'
import type { Session, Task } from './types'

const task = (id: string, updatedAt: number, o: Partial<Task> = {}): Task => ({ id, title: id, completed: false, projectId: 'inbox', estimate: 1, createdAt: 1, updatedAt, priority: 0, dueDate: null, completedAt: null, repeat: 'none', ...o } as Task)
const ses = (id: string, o: Partial<Session> = {}): Session => ({ id, taskId: null, startedAt: 1, durationMs: 60_000, status: 'completed', updatedAt: 1, ...o })
const src = (o: Partial<Source> = {}): Source => ({ projects: [{ id: 'inbox', name: 'Inbox', updatedAt: 0 }], tasks: [], sessions: [], unlocks: [], goals: [], settings: { ...DEFAULTS } as Source['settings'], prefsUpdatedAt: 0, ...o })

describe('backup file', () => {
  it('holds your own records only: no sample data, no built-in Inbox', () => {
    const b = makeBackup(src({ tasks: [task('a', 5), task('demo', 5, { demo: true })], sessions: [ses('s1'), ses('s2', { demo: true })], projects: [{ id: 'inbox', name: 'Inbox', updatedAt: 0 }, { id: 'p', name: 'P', updatedAt: 3 }] }), 5, 1000)
    expect(b.data.tasks.map((t) => t.id)).toEqual(['a']); expect(b.data.sessions.map((s) => s.id)).toEqual(['s1']); expect(b.data.projects.map((p) => p.id)).toEqual(['p'])
    expect(b.app).toBe('focus-todo'); expect(backupFilename(Date.UTC(2026, 11, 6))).toBe('focus-todo-backup-2026-12-06.json')
  })
  it('survives a round trip through text', () => {
    const b = makeBackup(src({ tasks: [task('a', 5)] }), 5, 1000), p = parseBackup(JSON.stringify(b), 5)
    expect(p.ok && p.backup.data.tasks[0].id).toBe('a')
  })
})

describe('reading a backup', () => {
  it('rejects bad input with a clear reason and never throws', () => {
    for (const bad of ['', 'not json', '[]', '{"app":"other"}', JSON.stringify({ app: 'focus-todo', format: 1, schema: 5 }), JSON.stringify({ app: 'focus-todo', format: 99, schema: 5, data: {} }), JSON.stringify({ app: 'focus-todo', format: 1, schema: 9, data: {} }), JSON.stringify({ app: 'focus-todo', format: 1, schema: 5, data: { tasks: 'x' } })]) {
      const p = parseBackup(bad, 5); expect(p.ok, bad).toBe(false); if (!p.ok) expect(p.error.length).toBeGreaterThan(5)
    }
  })
  it('drops records without an id or timestamp instead of trusting them', () => {
    const p = parseBackup(JSON.stringify({ app: 'focus-todo', format: 1, schema: 5, data: { tasks: [{ id: 'ok', updatedAt: 1 }, { title: 'no id', updatedAt: 1 }, { id: 'no time' }, null] } }), 5)
    expect(p.ok && p.backup.data.tasks.map((t) => t.id)).toEqual(['ok'])
  })
})

describe('restoring (a merge, never an overwrite)', () => {
  const backup = (tasks: Task[], sessions: Session[] = []) => { const p = parseBackup(JSON.stringify(makeBackup(src({ tasks, sessions }), 5)), 5); if (!p.ok) throw new Error(p.error); return p.backup }
  it('brings back everything into an empty app and marks it all to sync', () => {
    const m = mergeBackup(src(), backup([task('a', 5), task('b', 6)], [ses('s1')]))
    expect(m.tasks.map((t) => t.id)).toEqual(['a', 'b']); expect(m.sessions).toHaveLength(1); expect(m.added).toBe(3); expect(m.updated).toBe(0)
    expect(Object.keys(m.dirty).sort()).toEqual(['session:s1', 'task:a', 'task:b'])
  })
  it('keeps whatever is newer on this device, and replaces what the backup has newer', () => {
    const cur = src({ tasks: [task('same', 10, { title: 'device newer' }), task('old', 2, { title: 'device older' })] })
    const m = mergeBackup(cur, backup([task('same', 5, { title: 'backup older' }), task('old', 9, { title: 'backup newer' })]))
    expect(m.tasks.find((t) => t.id === 'same')!.title).toBe('device newer'); expect(m.tasks.find((t) => t.id === 'old')!.title).toBe('backup newer')
    expect(m.added).toBe(0); expect(m.updated).toBe(1); expect(Object.keys(m.dirty)).toEqual(['task:old'])
  })
  it('is safe to restore twice, and keeps tasks that are not in the backup', () => {
    const b = backup([task('a', 5)]), once = mergeBackup(src({ tasks: [task('mine', 7)] }), b)
    const twice = mergeBackup(src({ tasks: once.tasks }), b)
    expect(once.tasks.map((t) => t.id).sort()).toEqual(['a', 'mine']); expect(twice.added + twice.updated).toBe(0); expect(twice.dirty).toEqual({})
  })
  it('restores preferences only onto a device that has never saved any', () => {
    const b = parseBackup(JSON.stringify(makeBackup(src({ settings: { ...DEFAULTS, focusMin: 50 } as Source['settings'] }), 5)), 5); if (!b.ok) throw new Error()
    expect(mergeBackup(src({ prefsUpdatedAt: 0 }), b.backup).prefs?.focusMin).toBe(50); expect(mergeBackup(src({ prefsUpdatedAt: 99 }), b.backup).prefs).toBeNull()
  })
})
