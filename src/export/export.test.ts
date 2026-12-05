import ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'
import { buildSheets, wallClock } from './build'
import { safeText, toCsv } from './csv'
import { sheetsToXlsx } from './xlsx'
import type { Data } from '../reports/compute'
import type { Session, Task } from '../types'

const at = (iso: string) => Date.parse(iso)
const task = (id: string, o: Partial<Task> = {}): Task => ({
  id, title: id, projectId: 'work', estimate: 2, priority: 2, dueDate: '2026-05-20', completed: false, completedAt: null, createdAt: at('2026-05-01T08:00:00Z'), updatedAt: 0, ...o,
})
const ses = (id: string, iso: string, o: Partial<Session> = {}): Session => ({
  id, taskId: 'evil', startedAt: at(iso), durationMs: 25 * 60_000, status: 'completed', updatedAt: 0, ...o,
})

const EVIL = '=HYPERLINK("http://evil.example","click me")'
const data: Data = {
  projects: [{ id: 'inbox', name: 'Inbox', updatedAt: 0 }, { id: 'work', name: 'Work, "Q2"', updatedAt: 0 }],
  tasks: [task('evil', { title: EVIL, completed: true, completedAt: at('2026-05-13T12:00:00Z') }), task('plain', { title: 'Plain task', projectId: 'inbox' })],
  sessions: [
    ses('a', '2026-05-12T09:00:00Z'), ses('b', '2026-05-13T22:30:00Z'),
    ses('c', '2026-05-13T10:00:00Z', { status: 'abandoned', durationMs: 10 * 60_000 }),
    ses('d', '2026-05-13T10:30:00Z', { deleted: true }),
  ],
}
const opts = { data, tz: 'Asia/Kolkata', range: { from: '2026-05-12', to: '2026-05-14' }, projectId: 'all', today: '2026-05-14' }

describe('buildSheets', () => {
  const sheets = buildSheets(opts)
  const by = (n: string) => sheets.find((s) => s.name === n)!

  it('produces all the sheets', () => expect(sheets.map((s) => s.name)).toEqual(['Summary', 'Insights', 'Daily', 'Projects', 'Trend by project', 'Weekday', 'Punch card', 'Session lengths', 'Top tasks', 'Tasks', 'Sessions']))

  it('summary numbers match the report maths (Kolkata days: the 22:30Z session is on the 14th)', () => {
    const m = new Map(by('Summary').rows.map((r) => [r[0], r[1]]))
    expect(m.get('Pomodoros completed')).toBe(2)
    expect(m.get('Focus minutes')).toBe(50)
    expect(m.get('Interrupted sessions')).toBe(1)
    expect(m.get('Tasks completed')).toBe(1)
  })

  it('summary carries the detailed figures and the previous-period comparison', () => {
    const m = new Map(by('Summary').rows.map((r) => [r[0], r[1]]))
    expect(m.get('Active days')).toBe('2 of 3')
    expect(m.get('Consistency')).toBe('66.7%')
    expect(m.get('Completion rate')).toBe('66.7%')
    expect(m.get('Longest session (min)')).toBe(25)
    expect(m.get('Previous period focus minutes')).toBe(0)
    expect(m.get('Change in focus minutes')).toBe('n/a')
  })

  it('detailed sheets agree with the totals', () => {
    const num = (n: string, col: number) => by(n).rows.reduce((a, r) => a + (r[col] as number), 0)
    expect(num('Weekday', 3)).toBe(50)
    expect(num('Weekday', 2)).toBe(2)
    expect(by('Punch card').rows.flatMap((r) => r.slice(1) as number[]).reduce((a, b) => a + b, 0)).toBe(50)
    expect(num('Session lengths', 1)).toBe(2)
    expect(num('Session lengths', 2)).toBeCloseTo(1)
    expect(by('Daily').rows.map((r) => r[5])).toEqual([25, 25, 50])
    expect(num('Trend by project', by('Trend by project').columns.length - 1)).toBe(50)
    expect(by('Top tasks').rows[0][2]).toBe(50)
    expect(by('Insights').rows.length).toBeGreaterThan(0)
  })

  it('daily sheet is zero-filled and uses local days', () => {
    const rows = by('Daily').rows.map((r) => [(r[0] as Date).toISOString().slice(0, 10), r[1]])
    expect(rows).toEqual([['2026-05-12', 1], ['2026-05-13', 0], ['2026-05-14', 1]])
  })

  it('sessions sheet excludes tombstones and flags interrupted ones, in time order', () => {
    const rows = by('Sessions').rows
    expect(rows).toHaveLength(3)
    expect(rows.map((r) => r[5])).toEqual(['Completed', 'Interrupted', 'Completed'])
  })

  it('wallClock shows the local wall time in the date fields', () => {
    expect(wallClock(at('2026-05-13T22:30:00Z'), 'Asia/Kolkata').toISOString()).toBe('2026-05-14T04:00:00.000Z')
  })

  it('project filter narrows every sheet', () => {
    const s = buildSheets({ ...opts, projectId: 'inbox' })
    expect(s.find((x) => x.name === 'Tasks')!.rows.map((r) => r[0])).toEqual(['Plain task'])
    expect(s.find((x) => x.name === 'Sessions')!.rows).toHaveLength(0) // all sessions belong to the 'work' task
  })
})

describe('xlsx file', () => {
  it('returns a transferable ArrayBuffer (a Uint8Array/Buffer breaks worker postMessage in browsers)', async () => {
    const buf = await sheetsToXlsx(buildSheets(opts))
    expect(buf).toBeInstanceOf(ArrayBuffer)
    expect(new Uint8Array(buf).slice(0, 2)).toEqual(new Uint8Array([0x50, 0x4b])) // 'PK': a zip, which is what xlsx is
  })

  it('round-trips with real dates and numbers, and stores a formula-looking title as inert text', async () => {
    const buf = await sheetsToXlsx(buildSheets(opts))
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load(buf)
    expect(wb.getWorksheet('Session lengths')!.getColumn(3).numFmt).toBe('0.0%')
    expect(wb.worksheets.map((w) => w.name)).toEqual(['Summary', 'Insights', 'Daily', 'Projects', 'Trend by project', 'Weekday', 'Punch card', 'Session lengths', 'Top tasks', 'Tasks', 'Sessions'])

    const tasks = wb.getWorksheet('Tasks')!
    const titleCell = tasks.getCell('A2')
    expect(titleCell.type).toBe(ExcelJS.ValueType.String) // NOT Formula: Excel will not execute it
    expect(titleCell.value).toBe(EVIL)
    expect(tasks.getCell('D2').type).toBe(ExcelJS.ValueType.Date) // due date is a real date, so pivots/filters work
    expect(typeof tasks.getCell('E2').value).toBe('number')

    const daily = wb.getWorksheet('Daily')!
    expect(daily.getCell('A2').type).toBe(ExcelJS.ValueType.Date)
    expect(daily.getCell('A2').numFmt).toBe('yyyy-mm-dd')
    expect(daily.getCell('C2').value).toBe(25)
    expect(wb.getWorksheet('Sessions')!.views[0]).toMatchObject({ state: 'frozen', ySplit: 1 })
  })
})

describe('csv', () => {
  it('neutralises formula injection', () => {
    for (const bad of ['=1+1', '+SUM(A1)', '-2+3', '@cmd', '\tTAB']) expect(safeText(bad).startsWith("'")).toBe(true)
    expect(safeText('Plain task')).toBe('Plain task')
  })

  it('quotes commas/quotes, prefixes the evil title, keeps numbers unprefixed, adds a BOM', () => {
    const sessions = buildSheets(opts).find((s) => s.name === 'Sessions')!
    const csv = toCsv(sessions)
    expect(csv.startsWith('﻿')).toBe(true)
    expect(csv).toContain(`"'=HYPERLINK(""http://evil.example"",""click me"")"`)
    expect(csv).toContain('"Work, ""Q2"""')
    const first = csv.split('\r\n')[1].split(',')
    expect(first[0]).toBe('2026-05-12 14:30') // 09:00Z in Kolkata
    expect(csv).not.toMatch(/,'-?\d/) // numbers like 25 are not prefixed
  })
})
