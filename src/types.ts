export type Mode = 'focus' | 'short' | 'long' | 'stopwatch'
// 'timer' and 'prefs' are single-record kinds (ids 'current' / 'main') that carry the running timer and synced settings.
export type Kind = 'task' | 'project' | 'session' | 'goal' | 'timer' | 'prefs' | 'unlock'
export type Repeat = 'none' | 'daily' | 'weekly' | 'monthly'

// Every synced record carries updatedAt (for last-write-wins) and a soft-delete flag.
// `demo` marks sample data (see demo.ts): it is never sent to the server.
interface Synced { updatedAt: number; deleted?: boolean; demo?: boolean }

export interface Project extends Synced { id: string; name: string }

export interface Subtask { id: string; title: string; done: boolean }

export interface Task extends Synced {
  id: string
  title: string
  projectId: string | null
  estimate: number // planned pomodoros
  priority: 0 | 1 | 2 | 3 // 0 = none
  dueDate: string | null // 'YYYY-MM-DD' calendar date in the user's time zone (not a timestamp)
  repeat?: Repeat // recurring: completing it creates the next occurrence
  completed: boolean
  completedAt: number | null // needed for "tasks completed per day" reports
  createdAt: number
  notes?: string // free text, up to 10,000 characters (see taskDetails.ts)
  subtasks?: Subtask[] // a checklist, up to 50 items; saved with the task as one unit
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

// A reward bought with XP or gold (the item's currency says which). Append-only and keyed by the item, so buying the same item on two devices is one purchase.
export interface Unlock extends Synced { id: string; cost: number }

export interface Settings {
  focusMin: number
  shortMin: number
  longMin: number
  longEvery: number
  autoStartNext: boolean
  alarm: boolean // play a sound when a session ends
  noise: 'off' | 'white' | 'brown' // ambient noise while focusing
  accent: string // equipped colour theme key ('default' until you unlock another)
  alarmSound: string // equipped alarm sound key
  treeSet: string // equipped tree set key
  treeSetLog?: string // 'ms:set,ms:set' - when each tree set was equipped, so trees already grown keep the look they had
  weapon: string // equipped hero gear keys (see game/gear.ts)
  shield: string
  armor: string
  costume: string
  pet: string // equipped pet key like 'wolf:sand' ('' = none); shown beside the hero
  mount: string // equipped mount key, same format
  stance: string // how the hero is posed (see game/pixelHero.ts), free and cosmetic
  heroView?: 'both' | 'hero' | 'pet' // what the Hero tab shows: you, your pet or mount, or both (free and cosmetic)
  face?: string // the hero's face (see FACE_LIST in game/pixelHero.ts), free and cosmetic
  timeZone: string // IANA zone; "today"/"this week" in reports are computed in this zone
}
