import { describe, expect, it, vi } from 'vitest'
import { buildItems, fuzzyScore, rank, type PaletteContext } from './palette'
import type { Task } from './types'

const task = (id: string, title: string, o: Partial<Task> = {}): Task => ({ id, title, projectId: 'inbox', estimate: 1, priority: 0, dueDate: null, completed: false, completedAt: null, createdAt: 0, updatedAt: 0, ...o })
const ctx = (o: Partial<PaletteContext> = {}): PaletteContext => ({
  tasks: [task('1', 'Write the quarterly report'), task('2', 'Review pull requests'), task('3', 'Done thing', { completed: true }), task('4', 'Gone', { deleted: true })],
  projects: [{ id: 'inbox', name: 'Inbox', updatedAt: 0 }, { id: 'w', name: 'Work stuff', updatedAt: 0 }],
  timer: { status: 'idle', mode: 'focus' }, theme: 'light', go: vi.fn(),
  act: { start: vi.fn(), pause: vi.fn(), skip: vi.fn(), reset: vi.fn(), toggleTheme: vi.fn(), focusTask: vi.fn(), newTask: vi.fn(), scrollTo: vi.fn() }, ...o,
})

describe('fuzzyScore', () => {
  it('matches nothing when letters are missing or out of order', () => { expect(fuzzyScore('xyz', 'Start the timer')).toBeNull(); expect(fuzzyScore('ts', 'st')).toBeNull() })
  it('an empty query matches everything equally', () => expect(fuzzyScore('  ', 'anything')).toBe(0))
  it('is case-insensitive and ignores spaces in the query for scattered matches', () => expect(fuzzyScore('STT', 'Start the timer')).not.toBeNull())
  it('prefers a real substring, then a word start, over scattered letters', () => {
    const sub = fuzzyScore('time', 'Start the timer')!, scattered = fuzzyScore('time', 'Take it to my emu')!
    expect(sub).toBeGreaterThan(scattered)
    expect(fuzzyScore('rep', 'Report')!).toBeGreaterThan(fuzzyScore('rep', 'Prepare')!) // start of text beats middle
    expect(fuzzyScore('rev', 'Review pull requests')!).toBeGreaterThan(fuzzyScore('rev', 'Preview')!)
  })
  it('prefers shorter text on an equal match', () => expect(fuzzyScore('tab', 'Tab')!).toBeGreaterThan(fuzzyScore('tab', 'Tabulate everything now')!))
})

describe('buildItems', () => {
  it('offers the timer action that fits the state', () => {
    const label = (st: 'idle' | 'running' | 'paused') => buildItems(ctx({ timer: { status: st, mode: 'focus' } })).find((i) => ['start', 'pause'].includes(i.id))!.label
    expect(label('idle')).toBe('Start the timer'); expect(label('running')).toBe('Pause the timer'); expect(label('paused')).toBe('Resume the timer')
  })
  it('lists open tasks only, and a project action for each real project (not the inbox)', () => {
    const items = buildItems(ctx()), labels = items.map((i) => i.label)
    expect(labels).toContain('Focus on: Write the quarterly report'); expect(labels).not.toContain('Focus on: Done thing'); expect(labels).not.toContain('Focus on: Gone')
    expect(items.filter((i) => i.group === 'Projects').map((i) => i.label)).toEqual(['New task in Work stuff'])
  })
  it('runs the right thing', () => {
    const c = ctx(), items = buildItems(c), run = (id: string) => items.find((i) => i.id === id)!.run()
    run('task:2'); expect(c.act.focusTask).toHaveBeenCalledWith('2'); run('project:w'); expect(c.act.newTask).toHaveBeenCalledWith('#Work '); run('go-hero'); expect(c.go).toHaveBeenCalledWith('hero')
    run('theme'); expect(c.act.toggleTheme).toHaveBeenCalled(); run('log-time'); expect(c.go).toHaveBeenCalledWith('stats'); expect(c.act.scrollTo).toHaveBeenCalledWith('sec-sessions')
    expect(items.find((i) => i.id === 'theme')!.label).toBe('Switch to dark theme'); expect(buildItems(ctx({ theme: 'dark' })).find((i) => i.id === 'theme')!.label).toBe('Switch to light theme')
  })
})

describe('rank', () => {
  const items = buildItems(ctx())
  it('with no query shows the actions first, capped', () => { const r = rank(items, ''); expect(r).toHaveLength(10); expect(r[0].group).toBe('Actions') })
  it('finds a task by a few letters', () => expect(rank(items, 'quart')[0].id).toBe('task:1'))
  it('finds actions by their keywords, not just their names', () => { expect(rank(items, 'pomodoro')[0].id).toBe('start'); expect(rank(items, 'night')[0].id).toBe('theme'); expect(rank(items, 'weapon')[0].id).toBe('go-hero') })
  it('finds a task through its project name', () => expect(rank(buildItems(ctx({ tasks: [task('9', 'Fix bug', { projectId: 'w' })] })), 'bug')[0].id).toBe('task:9'))
  it('returns nothing when nothing fits, and honours the limit', () => { expect(rank(items, 'qqqzzz')).toEqual([]); expect(rank(items, 'o', 3)).toHaveLength(3) })
  it('puts a stronger match above a weaker one wherever they are listed', () => expect(rank(items, 'go to st')[0].id).toBe('go-stats'))
})
