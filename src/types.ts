export type Mode = 'focus' | 'short' | 'long'
export type Kind = 'task' | 'project' | 'session'

// Every synced record carries updatedAt (for last-write-wins) and a soft-delete flag.
interface Synced { updatedAt: number; deleted?: boolean }

export interface Project extends Synced { id: string; name: string }

export interface Task extends Synced {
  id: string
  title: string
  projectId: string | null
  estimate: number // planned pomodoros
  completed: boolean
  createdAt: number
}

// Append-only log of finished focus sessions. Stats and per-task counts are *derived*
// from this, because counters can't be merged safely across devices.
export interface Session extends Synced {
  id: string
  taskId: string | null
  startedAt: number
  durationMs: number
}

export interface Settings {
  focusMin: number
  shortMin: number
  longMin: number
  longEvery: number
  autoStartNext: boolean
}
