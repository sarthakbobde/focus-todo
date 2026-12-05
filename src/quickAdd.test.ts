import { describe, expect, it } from 'vitest'
import { parseQuickAdd, resolveDate } from './quickAdd'

const projects = [{ id: 'inbox', name: 'Inbox' }, { id: 'w', name: 'Work' }, { id: 's', name: 'Side Projects' }]
const TODAY = '2026-12-05' // a Saturday
const p = (s: string) => parseQuickAdd(s, projects, TODAY)

describe('parseQuickAdd', () => {
  it('leaves a plain title alone', () => {
    expect(p('Write the report')).toMatchObject({ title: 'Write the report', priority: null, projectId: null, estimate: null, dueDate: null, repeat: null, chips: [] })
  })

  it('understands every shortcut at once and removes them from the title', () => {
    const r = p('Quarterly review !high #work @tomorrow ~3 *weekly')
    expect(r).toMatchObject({ title: 'Quarterly review', priority: 3, projectId: 'w', estimate: 3, dueDate: '2026-12-06', repeat: 'weekly' })
    expect(r.chips.map((c) => c.kind)).toEqual(['priority', 'project', 'due', 'estimate', 'repeat'])
  })

  it('works anywhere in the sentence', () => {
    expect(p('!2 call mom @today').title).toBe('call mom')
    expect(p('buy milk ~2').estimate).toBe(2)
  })

  it('never swallows ordinary words (only sigils are special)', () => {
    expect(p('weekly report for tomorrow high priority').title).toBe('weekly report for tomorrow high priority')
    expect(p('email #nope about 3').projectId).toBeNull()
    expect(p('email #nope about 3').title).toBe('email #nope about 3') // unmatched #tag stays visible instead of vanishing
  })

  it('matches projects by case-insensitive prefix', () => {
    expect(p('x #WORK').projectId).toBe('w')
    expect(p('x #side').projectId).toBe('s')
    expect(p('x #in').projectId).toBe('inbox')
  })

  it('priorities accept words and numbers', () => {
    expect([p('a !low').priority, p('a !medium').priority, p('a !3').priority, p('a !9').priority]).toEqual([1, 2, 3, null])
  })

  it('estimate is limited to 1-20', () => {
    expect([p('a ~1').estimate, p('a ~20').estimate, p('a ~21').estimate, p('a ~0').estimate]).toEqual([1, 20, null, null])
  })

  it('a repeat without a date anchors on today', () => {
    expect(p('water plants *daily')).toMatchObject({ repeat: 'daily', dueDate: TODAY })
  })

  it('an invalid date is kept as text, not silently dropped', () => {
    expect(p('party @2026-02-30').title).toBe('party @2026-02-30')
    expect(p('party @2026-02-30').dueDate).toBeNull()
  })

  it('is empty-safe', () => {
    expect(p('   ').title).toBe('')
    expect(p('!high #work').title).toBe('') // nothing left to name the task: callers refuse to add it
  })
})

describe('resolveDate', () => {
  it('handles relative and absolute forms', () => {
    expect(resolveDate('today', TODAY)).toBe('2026-12-05')
    expect(resolveDate('+3d', TODAY)).toBe('2026-12-08')
    expect(resolveDate('+2w', TODAY)).toBe('2026-12-19')
    expect(resolveDate('2026-12-24', TODAY)).toBe('2026-12-24')
  })
  it('weekday means the NEXT such day (never today)', () => {
    expect(resolveDate('mon', TODAY)).toBe('2026-12-07')
    expect(resolveDate('sat', TODAY)).toBe('2026-12-12') // today is Saturday: next Saturday
    expect(resolveDate('friday', TODAY)).toBe('2026-12-11')
    expect(resolveDate('thurs', TODAY)).toBe('2026-12-10') // common abbreviations work
    expect(resolveDate('moz', TODAY)).toBeNull() // not a weekday: stays as text
  })
  it('crosses year ends', () => {
    expect(resolveDate('+30d', '2026-12-20')).toBe('2027-01-19')
  })
})
