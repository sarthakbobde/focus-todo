// The command palette's brain: a small fuzzy scorer and the list of things you can do. No dependency, and no React, so it is easy to test.
import type { Project, Task } from './types'

/** null = no match. Higher is better. Rewards contiguous matches, word starts and matches near the front, and prefers shorter text. */
export function fuzzyScore(query: string, text: string): number | null {
  const q = query.trim().toLowerCase(), t = text.toLowerCase()
  if (!q) return 0
  const at = t.indexOf(q)
  if (at >= 0) return 100 + (at === 0 ? 40 : /[\s:/-]/.test(t[at - 1]) ? 25 : 0) - at - t.length * 0.1 // a plain substring beats any scattered match
  let score = 0, ti = 0, prev = -2
  for (const ch of q) {
    if (ch === ' ') continue
    const found = t.indexOf(ch, ti)
    if (found < 0) return null
    score += found === prev + 1 ? 6 : 1 // consecutive letters
    if (found === 0 || /[\s:/-]/.test(t[found - 1])) score += 5 // start of a word
    score -= Math.min(found - ti, 6) * 0.3 // gaps cost a little
    prev = found; ti = found + 1
  }
  return score - t.length * 0.1
}

export interface PaletteItem { id: string; label: string; group: string; keywords?: string; run: () => void }

const GROUP_ORDER = ['Actions', 'Go to', 'Tasks', 'Projects']

export function rank(items: PaletteItem[], query: string, limit = 10): PaletteItem[] {
  if (!query.trim()) return items.slice(0, limit)
  const scored: { item: PaletteItem; score: number; i: number }[] = []
  items.forEach((item, i) => {
    const a = fuzzyScore(query, item.label), b = item.keywords ? fuzzyScore(query, item.keywords) : null
    const score = a !== null && b !== null ? Math.max(a, b * 0.6) : a !== null ? a : b !== null ? b * 0.6 : null
    if (score !== null) scored.push({ item, score, i })
  })
  return scored.sort((x, y) => y.score - x.score || GROUP_ORDER.indexOf(x.item.group) - GROUP_ORDER.indexOf(y.item.group) || x.i - y.i).slice(0, limit).map((x) => x.item)
}

export type TabId = 'tasks' | 'stats' | 'forest' | 'journey' | 'hero' | 'settings'
export interface PaletteContext {
  tasks: Task[]; projects: Project[]
  timer: { status: 'idle' | 'running' | 'paused'; mode: string }
  theme: 'light' | 'dark'
  go: (tab: TabId) => void
  act: { start: () => void; pause: () => void; skip: () => void; reset: () => void; toggleTheme: () => void; focusTask: (id: string) => void; newTask: (draft: string) => void; scrollTo: (id: string) => void }
}

export function buildItems(c: PaletteContext): PaletteItem[] {
  const items: PaletteItem[] = []
  const add = (group: string, id: string, label: string, run: () => void, keywords?: string) => items.push({ id, label, group, run, keywords })
  if (c.timer.status === 'running') add('Actions', 'pause', 'Pause the timer', c.act.pause, 'stop')
  else add('Actions', 'start', c.timer.status === 'paused' ? 'Resume the timer' : 'Start the timer', c.act.start, 'begin focus pomodoro play')
  add('Actions', 'skip', 'Skip to the next block', c.act.skip, 'break next')
  add('Actions', 'reset', 'Reset the timer', c.act.reset, 'restart')
  add('Actions', 'new-task', 'New task', () => c.act.newTask(''), 'add create todo')
  add('Actions', 'theme', c.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme', c.act.toggleTheme, 'appearance mode night')
  add('Actions', 'log-time', 'Log time manually', () => { c.go('stats'); c.act.scrollTo('sec-sessions') }, 'add edit delete session forgot')
  add('Go to', 'go-tasks', 'Go to Tasks', () => c.go('tasks'), 'todo list')
  add('Go to', 'go-stats', 'Go to Stats', () => c.go('stats'), 'reports charts analytics')
  add('Go to', 'go-forest', 'Go to Forest', () => c.go('forest'), 'trees achievements records shop')
  add('Go to', 'go-journey', 'Go to Journey', () => c.go('journey'), 'map road story chapters adventure travel')
  add('Go to', 'go-hero', 'Go to Hero', () => c.go('hero'), 'battle army pets gear weapon enemy rpg')
  add('Go to', 'go-settings', 'Go to Settings', () => c.go('settings'), 'preferences account sync sample data')
  for (const t of c.tasks) if (!t.deleted && !t.completed) add('Tasks', `task:${t.id}`, `Focus on: ${t.title}`, () => c.act.focusTask(t.id), t.title)
  for (const p of c.projects) if (p.id !== 'inbox' && !p.deleted) add('Projects', `project:${p.id}`, `New task in ${p.name}`, () => c.act.newTask(`#${p.name.split(' ')[0]} `), `project ${p.name}`)
  return items
}
