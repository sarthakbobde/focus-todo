export type Mode = 'focus' | 'short' | 'long'
export type Kind = 'task' | 'project' | 'session' | 'goal'

// Every synced record carries updatedAt (for last-write-wins) and a soft-delete flag.
interface Synced { updatedAt: number; deleted?: boolean }

export interface Project extends Synced { id: string; name: string }

export interface Task extends Synced {
  id: string
  title: string
  projectId: string | null
  estimate: number // planned pomodoros
  priority: 0 | 1 | 2 | 3 // 0 = none
  dueDate: string | null // 'YYYY-MM-DD' calendar date in the user's time zone (not a timestamp)
  completed: boolean
  completedAt: number | null // needed for "tasks completed per day" reports
  createdAt: number
}

// Append-only log of focus sessions. Stats and per-task counts are *derived* from this,
// because counters can't be merged safely across devices.
export interface Session extends Synced {
  id: string
  taskId: string | null
  startedAt: number
  durationMs: number // actual focused time (full length when completed, elapsed when abandoned)
  status: 'completed' | 'abandoned'
  note?: string
}

export interface Goal extends Synced {
  id: string // 'daily' for now
  metric: 'minutes' | 'pomodoros'
  target: number
}

export interface Settings {
  focusMin: number
  shortMin: number
  longMin: number
  longEvery: number
  autoStartNext: boolean
  timeZone: string // IANA zone; "today"/"this week" in reports are computed in this zone
}
