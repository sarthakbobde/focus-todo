import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { appStorage } from './storage'
import { defaultTimeZone } from './time'
import type { Goal, Kind, Mode, Project, Session, Settings, Task } from './types'

export interface RemoteChange { kind: Kind; id: string; data: Record<string, unknown>; updatedAt: number; deleted: boolean }

const uid = () => crypto.randomUUID()

const DEFAULTS: Settings = {
  focusMin: 25, shortMin: 5, longMin: 15, longEvery: 4, autoStartNext: false, timeZone: defaultTimeZone(),
}
const INBOX: Project = { id: 'inbox', name: 'Inbox', updatedAt: 0 } // built in on every device, never synced

// A focus block abandoned before this much time is noise (misclicks), not a session.
const MIN_ABANDONED_MS = 60_000

export const modeMs = (mode: Mode, s: Settings) =>
  (mode === 'focus' ? s.focusMin : mode === 'short' ? s.shortMin : s.longMin) * 60_000

export interface NewTask { title: string; projectId: string | null; estimate: number; priority?: Task['priority']; dueDate?: string | null }

interface State {
  projects: Project[]
  tasks: Task[]
  sessions: Session[]
  goals: Goal[]
  settings: Settings
  activeTaskId: string | null

  // Timer: we store *timestamps*, not a ticking counter. Remaining time is derived
  // from the clock, so it survives tab throttling, reloads and (later) multi-device sync.
  mode: Mode
  status: 'idle' | 'running' | 'paused'
  endsAt: number | null // when running
  remainingMs: number // when idle/paused
  startedAt: number | null // when the current focus block began (for stats)
  focusCount: number // focus blocks completed in total; drives the long-break cadence

  // Sync bookkeeping. `dirty` = records changed locally and not yet acknowledged by the server.
  cursor: number
  dirty: Record<string, true> // key: `${kind}:${id}`
  applyRemote: (changes: RemoteChange[], cursor: number) => void
  markSynced: (sent: { key: string; updatedAt: number }[]) => void
  markAllDirty: () => void
  resetData: () => void

  addProject: (name: string) => void
  addTask: (t: NewTask) => void
  toggleTask: (id: string) => void
  removeTask: (id: string) => void
  setActiveTask: (id: string | null) => void
  setDailyGoal: (metric: Goal['metric'], target: number) => void
  updateSettings: (p: Partial<Settings>) => void

  start: () => void
  pause: () => void
  reset: () => void
  skip: () => void
  complete: () => void
}

type Set = (p: Partial<State> | ((s: State) => Partial<State>)) => void

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      projects: [INBOX],
      tasks: [],
      sessions: [],
      goals: [],
      settings: DEFAULTS,
      activeTaskId: null,
      mode: 'focus',
      status: 'idle',
      endsAt: null,
      remainingMs: DEFAULTS.focusMin * 60_000,
      startedAt: null,
      focusCount: 0,
      cursor: 0,
      dirty: {},

      addProject: (name) =>
        set((s) => {
          const p: Project = { id: uid(), name, updatedAt: Date.now() }
          return { projects: [...s.projects, p], dirty: { ...s.dirty, [`project:${p.id}`]: true } }
        }),
      addTask: ({ title, projectId, estimate, priority = 0, dueDate = null }) =>
        set((s) => {
          const now = Date.now()
          const t: Task = {
            id: uid(), title, projectId, estimate, priority, dueDate,
            completed: false, completedAt: null, createdAt: now, updatedAt: now,
          }
          return { tasks: [...s.tasks, t], dirty: { ...s.dirty, [`task:${t.id}`]: true } }
        }),
      toggleTask: (id) =>
        set((s) => {
          const now = Date.now()
          return {
            tasks: s.tasks.map((t) =>
              t.id === id
                ? { ...t, completed: !t.completed, completedAt: t.completed ? null : now, updatedAt: bump(t.updatedAt) }
                : t,
            ),
            dirty: { ...s.dirty, [`task:${id}`]: true },
          }
        }),
      // Soft delete: the tombstone must sync so other devices delete it too.
      removeTask: (id) =>
        set((s) => ({
          tasks: s.tasks.map((t) => (t.id === id ? { ...t, deleted: true, updatedAt: bump(t.updatedAt) } : t)),
          dirty: { ...s.dirty, [`task:${id}`]: true },
          activeTaskId: s.activeTaskId === id ? null : s.activeTaskId,
        })),
      setActiveTask: (id) => set({ activeTaskId: id }),
      setDailyGoal: (metric, target) =>
        set((s) => {
          const prev = s.goals.find((g) => g.id === 'daily')
          const goal: Goal = { id: 'daily', metric, target, updatedAt: bump(prev?.updatedAt ?? 0) }
          return { goals: [...s.goals.filter((g) => g.id !== 'daily'), goal], dirty: { ...s.dirty, 'goal:daily': true } }
        }),

      applyRemote: (changes, cursor) =>
        set((s) => {
          const lists: Record<Kind, { id: string; updatedAt: number }[]> = {
            task: [...s.tasks], project: [...s.projects], session: [...s.sessions], goal: [...s.goals],
          }
          for (const c of changes) {
            const list = lists[c.kind]
            if (!list) continue // unknown kind from a newer server: ignore rather than crash
            const i = list.findIndex((r) => r.id === c.id)
            if (i >= 0) {
              // Dirty local edit: keep it unless the server copy is newer (LWW).
              // Clean local copy: the server is the source of truth. This also adopts the
              // server's clamped timestamp for records we just pushed, so devices cannot diverge.
              if (s.dirty[`${c.kind}:${c.id}`] ? list[i].updatedAt >= c.updatedAt : list[i].updatedAt === c.updatedAt) continue
            }
            const rec = { ...c.data, id: c.id, updatedAt: c.updatedAt, deleted: c.deleted }
            if (i >= 0) list[i] = rec
            else list.push(rec)
          }
          return {
            tasks: lists.task as Task[], projects: lists.project as Project[],
            sessions: lists.session as Session[], goals: lists.goal as Goal[], cursor,
          }
        }),
      // Clear dirty only if the record has not been edited again while the request was in flight.
      markSynced: (sent) =>
        set((s) => {
          const dirty = { ...s.dirty }
          for (const { key, updatedAt } of sent) {
            const rec = findRecord(s, key)
            if (!rec || rec.updatedAt === updatedAt) delete dirty[key]
          }
          return { dirty }
        }),
      markAllDirty: () =>
        set((s) => {
          const dirty: Record<string, true> = {}
          s.tasks.forEach((t) => (dirty[`task:${t.id}`] = true))
          s.sessions.forEach((x) => (dirty[`session:${x.id}`] = true))
          s.goals.forEach((g) => (dirty[`goal:${g.id}`] = true))
          s.projects.forEach((p) => p.id !== 'inbox' && (dirty[`project:${p.id}`] = true))
          return { dirty, cursor: 0 }
        }),
      // Called on logout so the next account never inherits this account's data.
      resetData: () =>
        set({ tasks: [], sessions: [], goals: [], projects: [INBOX], dirty: {}, cursor: 0, activeTaskId: null }),

      updateSettings: (p) =>
        set((s) => {
          const settings = { ...s.settings, ...p }
          return { settings, ...(s.status === 'idle' ? { remainingMs: modeMs(s.mode, settings) } : {}) }
        }),

      start: () => {
        const { status, remainingMs, mode, startedAt } = get()
        if (status === 'running') return
        const now = Date.now()
        set({
          status: 'running',
          endsAt: now + remainingMs,
          startedAt: mode === 'focus' ? (startedAt ?? now) : null,
        })
      },
      pause: () => {
        const { status, endsAt } = get()
        if (status !== 'running' || endsAt == null) return
        set({ status: 'paused', endsAt: null, remainingMs: Math.max(0, endsAt - Date.now()) })
      },
      reset: () => {
        const s = get()
        set({
          ...abandonPatch(s),
          status: 'idle', endsAt: null, startedAt: null, remainingMs: modeMs(s.mode, s.settings),
        })
      },
      skip: () => advance(set, get, false),
      complete: () => advance(set, get, true),
    }),
    {
      name: 'focus-todo-v1',
      version: 3,
      storage: createJSONStorage(() => appStorage),
      migrate: (old, version) => migrate(old as Record<string, any>, version) as unknown as State,
      // Persisted state from older versions may lack newer settings keys: layer it over the defaults.
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<State>
        return { ...current, ...p, settings: { ...current.settings, ...p.settings } }
      },
    },
  ),
)

export function migrate(old: Record<string, any>, version: number) {
  let s = old
  if (version < 2) {
    // v1: stored `done` counter, no updatedAt. Counts now derive from sessions.
    s = {
      ...s, cursor: 0, dirty: {},
      tasks: (s.tasks ?? []).map(({ done: _d, ...t }: any) => ({ ...t, updatedAt: t.createdAt ?? Date.now() })),
      sessions: (s.sessions ?? []).map((x: any) => ({ ...x, updatedAt: x.startedAt })),
      projects: (s.projects ?? []).map((p: any) => ({ ...p, updatedAt: p.updatedAt ?? 0 })),
    }
  }
  if (version < 3) {
    // v3: analytics fields. Everything we already recorded was a completed session.
    s = {
      ...s,
      goals: s.goals ?? [],
      tasks: (s.tasks ?? []).map((t: any) => ({
        priority: 0, dueDate: null,
        ...t,
        completedAt: t.completedAt ?? (t.completed ? t.updatedAt : null),
      })),
      sessions: (s.sessions ?? []).map((x: any) => ({ status: 'completed', ...x })),
      settings: { ...s.settings, timeZone: s.settings?.timeZone ?? defaultTimeZone() },
    }
  }
  return s
}

// If a focus block is abandoned (reset/skip) after real effort, keep a record of it.
// Reports count only 'completed', but abandoned sessions measure interruptions.
function abandonPatch(s: State): Partial<State> {
  if (s.mode !== 'focus' || s.status === 'idle' || s.startedAt == null) return {}
  const left = s.status === 'running' && s.endsAt ? Math.max(0, s.endsAt - Date.now()) : s.remainingMs
  const elapsed = modeMs('focus', s.settings) - left
  if (elapsed < MIN_ABANDONED_MS) return {}
  const session: Session = {
    id: uid(), taskId: s.activeTaskId, startedAt: s.startedAt, durationMs: elapsed,
    status: 'abandoned', updatedAt: s.startedAt,
  }
  return { sessions: [...s.sessions, session], dirty: { ...s.dirty, [`session:${session.id}`]: true } }
}

function advance(set: Set, get: () => State, record: boolean) {
  const s = get()
  let { focusCount } = s
  let patch: Partial<State> = {}

  if (s.mode === 'focus' && record) {
    focusCount += 1
    const started = s.startedAt ?? Date.now()
    const session: Session = {
      id: uid(), taskId: s.activeTaskId, startedAt: started, durationMs: modeMs('focus', s.settings),
      status: 'completed', updatedAt: started,
    }
    patch = { sessions: [...s.sessions, session], dirty: { ...s.dirty, [`session:${session.id}`]: true } }
  } else if (s.mode === 'focus') {
    patch = abandonPatch(s) // skipped mid-focus
  }

  // focusCount > 0 guard: skipping the very first focus block must not trigger a long break (0 % n === 0).
  const next: Mode = s.mode === 'focus'
    ? focusCount > 0 && focusCount % s.settings.longEvery === 0 ? 'long' : 'short'
    : 'focus'
  const ms = modeMs(next, s.settings)
  const auto = record && s.settings.autoStartNext
  set({
    ...patch,
    focusCount,
    mode: next,
    status: auto ? 'running' : 'idle',
    endsAt: auto ? Date.now() + ms : null,
    remainingMs: ms,
    startedAt: auto && next === 'focus' ? Date.now() : null,
  })
}

// Guarantee a strictly increasing updatedAt even if two edits land in the same millisecond
// (or the device clock stepped backwards), otherwise LWW could drop the second edit.
const bump = (prev: number) => Math.max(Date.now(), prev + 1)

export function findRecord(s: Pick<State, 'tasks' | 'projects' | 'sessions' | 'goals'>, key: string) {
  const [kind, id] = key.split(':')
  const list = kind === 'task' ? s.tasks : kind === 'project' ? s.projects : kind === 'goal' ? s.goals : s.sessions
  return (list as { id: string; updatedAt: number }[]).find((r) => r.id === id)
}
