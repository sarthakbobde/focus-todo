import { addDays } from './time'
import type { Project, Repeat, Task } from './types'

// One-line task entry. Every shortcut starts with a sigil, so ordinary words in a title are never
// swallowed by accident ("weekly report" stays a title; "*weekly" sets the repeat).
//   !high !med !low  (or !1 !2 !3)     priority
//   #work                              project (name prefix, case-insensitive)
//   ~3                                 estimated pomodoros
//   @today @tomorrow @mon @2026-12-24 @+3d @+2w     due date
//   *daily *weekly *monthly            repeat (needs a date; defaults to today)
export interface Parsed {
  title: string
  priority: Task['priority'] | null
  projectId: string | null
  estimate: number | null
  dueDate: string | null
  repeat: Repeat | null
  chips: { kind: 'priority' | 'project' | 'estimate' | 'due' | 'repeat'; label: string }[]
}

const PRIORITY: Record<string, Task['priority']> = { '1': 1, low: 1, '2': 2, med: 2, medium: 2, '3': 3, high: 3 }
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
const dow = (key: string) => new Date(`${key}T00:00:00Z`).getUTCDay()

export function resolveDate(word: string, today: string): string | null {
  const w = word.toLowerCase()
  if (w === 'today') return today
  if (w === 'tomorrow' || w === 'tmr') return addDays(today, 1)
  if (/^\d{4}-\d{2}-\d{2}$/.test(w)) return Number.isNaN(Date.parse(`${w}T00:00:00Z`)) || new Date(`${w}T00:00:00Z`).toISOString().slice(0, 10) !== w ? null : w
  const rel = /^\+(\d{1,3})([dw])$/.exec(w)
  if (rel) return addDays(today, Number(rel[1]) * (rel[2] === 'w' ? 7 : 1))
  const day = DAYS.findIndex((d) => w.startsWith(d) && 'sunday monday tuesday wednesday thursday friday saturday'.split(' ')[DAYS.indexOf(d)].startsWith(w))
  if (day >= 0) { // the NEXT such weekday, never today (so "@mon" on a Monday means next week)
    const ahead = ((day - dow(today) + 6) % 7) + 1
    return addDays(today, ahead)
  }
  return null
}

export function parseQuickAdd(input: string, projects: Pick<Project, 'id' | 'name'>[], today: string): Parsed {
  const out: Parsed = { title: '', priority: null, projectId: null, estimate: null, dueDate: null, repeat: null, chips: [] }
  const kept: string[] = []
  for (const word of input.trim().split(/\s+/)) {
    const sigil = word[0], rest = word.slice(1)
    let used = false
    if (rest) {
      if (sigil === '!' && rest.toLowerCase() in PRIORITY) {
        out.priority = PRIORITY[rest.toLowerCase()]; used = true
        out.chips.push({ kind: 'priority', label: ['', 'Low', 'Medium', 'High'][out.priority] + ' priority' })
      } else if (sigil === '#') {
        const q = rest.toLowerCase()
        const p = projects.find((x) => x.name.toLowerCase() === q) ?? projects.find((x) => x.name.toLowerCase().startsWith(q))
        if (p) { out.projectId = p.id; used = true; out.chips.push({ kind: 'project', label: p.name }) }
      } else if (sigil === '~' && /^\d{1,2}$/.test(rest) && +rest >= 1 && +rest <= 20) {
        out.estimate = +rest; used = true; out.chips.push({ kind: 'estimate', label: `${rest} 🍅` })
      } else if (sigil === '@') {
        const d = resolveDate(rest, today)
        if (d) { out.dueDate = d; used = true; out.chips.push({ kind: 'due', label: d === today ? 'Today' : d === addDays(today, 1) ? 'Tomorrow' : d }) }
      } else if (sigil === '*' && ['daily', 'weekly', 'monthly'].includes(rest.toLowerCase())) {
        out.repeat = rest.toLowerCase() as Repeat; used = true; out.chips.push({ kind: 'repeat', label: `Repeats ${rest.toLowerCase()}` })
      }
    }
    if (!used) kept.push(word)
  }
  if (out.repeat && !out.dueDate) { out.dueDate = today; out.chips.push({ kind: 'due', label: 'Today' }) } // a repeat needs an anchor date
  out.title = kept.join(' ').trim()
  return out
}
