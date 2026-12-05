// Notes and a checklist on a task. They live INSIDE the task record (no new sync kind), so the whole checklist is one unit under
// last-write-wins: if two devices edit it at once, the later task write wins. Limits keep one task from bloating every sync.
import type { Subtask } from './types'

export const NOTES_MAX = 10_000 // characters, about 10 KB of text
export const SUBTASKS_MAX = 50
export const SUBTASK_TITLE_MAX = 200

export const clampNotes = (s: string) => s.slice(0, NOTES_MAX)
export function clampSubtasks(list: Subtask[]): Subtask[] {
  return list.slice(0, SUBTASKS_MAX).map((x) => ({ id: x.id, title: x.title.trim().slice(0, SUBTASK_TITLE_MAX), done: !!x.done })).filter((x) => x.title)
}
/** Adds an item (ignored when blank or the list is full). */
export function withSubtask(list: Subtask[], title: string, id: string): Subtask[] {
  const t = title.trim().slice(0, SUBTASK_TITLE_MAX)
  return !t || list.length >= SUBTASKS_MAX ? list : [...list, { id, title: t, done: false }]
}
export const toggleSubtask = (list: Subtask[], id: string) => list.map((x) => (x.id === id ? { ...x, done: !x.done } : x))
export const removeSubtask = (list: Subtask[], id: string) => list.filter((x) => x.id !== id)
export const renameSubtask = (list: Subtask[], id: string, title: string) => list.map((x) => (x.id === id ? { ...x, title } : x))
export const progress = (list: Subtask[] | undefined) => ({ done: (list ?? []).filter((x) => x.done).length, total: (list ?? []).length })
/** The checklist of a repeating task starts fresh each time. */
export const reset = (list: Subtask[] | undefined) => (list ?? []).map((x) => ({ ...x, done: false }))
