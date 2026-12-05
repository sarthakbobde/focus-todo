// Sample data: 60 days of believable focus history so you can try the stats, forest and RPG without weeks of real use.
// Every record carries `demo: true`. Demo records are never sent to the server (see serialize in store.ts) and one click removes
// them all. The generator is deterministic for a given (now, zone, seed), which keeps it testable.
import { addDays, dayKey, fromLocalInput } from './time'
import type { Project, Session, Task } from './types'

export const DEMO_DAYS = 60

// A tiny seeded PRNG (mulberry32), so "random" is repeatable.
function rng(seed: number) {
  let a = seed >>> 0
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

export interface DemoData { projects: Project[]; tasks: Task[]; sessions: Session[] }
const PROJECTS = ['Demo: Work', 'Demo: Study']
const TASKS: [string, number, number][] = [ // title, project index, estimate
  ['Write the quarterly report', 0, 6], ['Review pull requests', 0, 3], ['Plan the roadmap', 0, 5], ['Clear the inbox', 0, 2], ['Prepare the client demo', 0, 4], ['Fix the flaky test', 0, 3],
  ['Read chapter on algorithms', 1, 4], ['Practice past exam papers', 1, 6], ['Write essay draft', 1, 5], ['Flashcards: vocabulary', 1, 3], ['Summarise lecture notes', 1, 3], ['Plan the study schedule', 1, 1],
]

export function makeDemo(now: number, tz: string, seed = 7): DemoData {
  const rand = rng(seed), pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)]
  const today = dayKey(now, tz)
  const projects: Project[] = PROJECTS.map((name, i) => ({ id: `demo-proj-${i + 1}`, name, updatedAt: now, demo: true }))
  const tasks: Task[] = TASKS.map(([title, p, estimate], i) => ({
    id: `demo-task-${i + 1}`, title, projectId: projects[p].id, estimate, priority: ([0, 1, 2, 3] as const)[i % 4], dueDate: i % 3 === 0 ? addDays(today, (i % 5) - 1) : null,
    completed: false, completedAt: null, createdAt: now - (DEMO_DAYS - i * 3) * 86_400_000, updatedAt: now, demo: true,
    ...(i === 0 ? { notes: 'Numbers are in the shared sheet. Ask finance about Q3.', subtasks: [{ id: 'demo-s1', title: 'Collect figures', done: true }, { id: 'demo-s2', title: 'Draft summary', done: true }, { id: 'demo-s3', title: 'Send for review', done: false }] } : {}),
  }))
  const sessions: Session[] = []
  let n = 0
  for (let back = DEMO_DAYS; back >= 1; back--) { // yesterday and earlier: today is left for you
    const day = addDays(today, -back), dow = new Date(`${day}T12:00:00Z`).getUTCDay(), weekend = dow === 0 || dow === 6
    if (rand() < (weekend ? 0.6 : 0.15)) continue // days off
    const count = weekend ? 1 + Math.floor(rand() * 2) : 2 + Math.floor(rand() * 5)
    let minute = 8 * 60 + Math.floor(rand() * 180)
    for (let k = 0; k < count; k++) {
      const long = rand() < 0.22, len = long ? pick([45, 50, 60]) : 25
      const hh = String(Math.floor(minute / 60)).padStart(2, '0'), mm = String(minute % 60).padStart(2, '0')
      const startedAt = fromLocalInput(`${day}T${hh}:${mm}`, tz)!
      if (startedAt + len * 60_000 > now) break
      const task = rand() < 0.85 ? pick(tasks) : null, abandoned = rand() < 0.08
      sessions.push({ id: `demo-${++n}`, taskId: task?.id ?? null, startedAt, durationMs: (abandoned ? Math.max(5, Math.floor(len * 0.4)) : len) * 60_000, status: abandoned ? 'abandoned' : 'completed', updatedAt: startedAt, demo: true })
      minute += len + (k % 4 === 3 ? 30 : 5) + Math.floor(rand() * 40) // short breaks, a longer one every fourth
      if (minute > 21 * 60) break
    }
  }
  // Finish some tasks on the last day they were worked on, so "tasks completed" has history too.
  for (const t of tasks) {
    const last = sessions.filter((s) => s.taskId === t.id).at(-1)
    if (last && rand() < 0.55 && t.id !== 'demo-task-1') { t.completed = true; t.completedAt = last.startedAt + last.durationMs; t.updatedAt = t.completedAt }
  }
  return { projects, tasks, sessions }
}

export const isDemo = (r: { demo?: boolean }) => !!r.demo
