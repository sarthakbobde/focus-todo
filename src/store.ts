import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Kind, Mode, Project, Session, Settings, Task } from './types'

export interface RemoteChange { kind: Kind; id: string; data: Record<string, unknown>; updatedAt: number; deleted: boolean }

const uid = () => crypto.randomUUID()

const DEFAULTS: Settings = { focusMin: 25, shortMin: 5, longMin: 15, longEvery: 4, autoStartNext: false }

export const modeMs = (mode: Mode, s: Settings) =>
  (mode === 'focus' ? s.focusMin : mode === 'short' ? s.shortMin : s.longMin) * 60_000

interface State {
  projects: Project[]
  tasks: Task[]
  sessions: Session[]
  settings: Settings
  activeTaskId: string | null

  // Timer: we store *timestamps*, not a ticking counter. Remaining time is derived
  // from the clock, so it survives tab throttling, reloads and (later) multi-device sync.
  mode: Mode
  status: 'idle' | 'running' | 'paused'
  endsAt: number | null // when running
  remainingMs: number // when idle/paused
  startedAt: number | null // when the current focus block began (for stats)
  focusCount: number // focus blocks completed since last long break

  // Sync bookkeeping. `dirty` = records changed locally and not yet acknowledged by the server.
  cursor: number
  dirty: Record<string, true> // key: `${kind}:${id}`
  applyRemote: (changes: RemoteChange[], cursor: number) => void
  markSynced: (sent: { key: string; updatedAt: number }[]) => void
  markAllDirty: () => void
  resetData: () => void

  addProject: (name: string) => void
  addTask: (title: string, projectId: string | null, estimate: number) => void
  toggleTask: (id: string) => void
  removeTask: (id: string) => void
  setActiveTask: (id: string | null) => void
  updateSettings: (p: Partial<Settings>) => void

  start: () => void
  pause: () => void
  reset: () => void
  skip: () => void
  complete: () => void
}

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      projects: [{ id: 'inbox', name: 'Inbox', updatedAt: 0 }],
      tasks: [],
      sessions: [],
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
      addTask: (title, projectId, estimate) =>
        set((s) => {
          const now = Date.now()
          const t: Task = { id: uid(), title, projectId, estimate, completed: false, createdAt: now, updatedAt: now }
          return { tasks: [...s.tasks, t], dirty: { ...s.dirty, [`task:${t.id}`]: true } }
        }),
      toggleTask: (id) =>
        set((s) => ({
          tasks: s.tasks.map((t) => (t.id === id ? { ...t, completed: !t.completed, updatedAt: bump(t.updatedAt) } : t)),
          dirty: { ...s.dirty, [`task:${id}`]: true },
        })),
      // Soft delete: the tombstone must sync so other devices delete it too.
      removeTask: (id) =>
        set((s) => ({
          tasks: s.tasks.map((t) => (t.id === id ? { ...t, deleted: true, updatedAt: bump(t.updatedAt) } : t)),
          dirty: { ...s.dirty, [`task:${id}`]: true },
          activeTaskId: s.activeTaskId === id ? null : s.activeTaskId,
        })),

      applyRemote: (changes, cursor) =>
        set((s) => {
          const tasks = [...s.tasks], projects = [...s.projects], sessions = [...s.sessions]
          const lists = { task: tasks, project: projects, session: sessions } as Record<Kind, { id: string; updatedAt: number }[]>
          for (const c of changes) {
            const list = lists[c.kind]
            const i = list.findIndex((r) => r.id === c.id)
            // LWW on the client too: keep local if it is newer (it is probably dirty and will be pushed).
            if (i >= 0 && list[i].updatedAt >= c.updatedAt) continue
            const rec = { ...c.data, id: c.id, updatedAt: c.updatedAt, deleted: c.deleted }
            if (i >= 0) list[i] = rec as never
            else list.push(rec as never)
          }
          return { tasks, projects, sessions, cursor }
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
          s.projects.forEach((p) => p.id !== 'inbox' && (dirty[`project:${p.id}`] = true))
          return { dirty, cursor: 0 }
        }),
      // Called on logout so the next account never inherits this account's data.
      resetData: () =>
        set({ tasks: [], sessions: [], projects: [{ id: 'inbox', name: 'Inbox', updatedAt: 0 }], dirty: {}, cursor: 0, activeTaskId: null }),
      setActiveTask: (id) => set({ activeTaskId: id }),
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
        const { mode, settings } = get()
        set({ status: 'idle', endsAt: null, startedAt: null, remainingMs: modeMs(mode, settings) })
      },
      skip: () => advance(set, get, false),
      complete: () => advance(set, get, true),
    }),
    {
      name: 'focus-todo-v1',
      version: 2,
      // v1 had a stored `done` counter and no updatedAt. Counts now derive from sessions.
      migrate: (old: any) => ({
        ...old,
        cursor: 0,
        dirty: {},
        tasks: (old.tasks ?? []).map(({ done: _d, ...t }: any) => ({ ...t, updatedAt: t.createdAt ?? Date.now() })),
        sessions: (old.sessions ?? []).map((x: any) => ({ ...x, updatedAt: x.startedAt })),
        projects: (old.projects ?? []).map((p: any) => ({ ...p, updatedAt: p.updatedAt ?? 0 })),
      }),
    },
  ),
)

type Set = (p: Partial<State> | ((s: State) => Partial<State>)) => void

function advance(set: Set, get: () => State, record: boolean) {
  const s = get()
  let { focusCount } = s
  const patch: Partial<State> = {}

  if (s.mode === 'focus' && record) {
    focusCount += 1
    const started = s.startedAt ?? Date.now()
    const session = { id: uid(), taskId: s.activeTaskId, startedAt: started, durationMs: modeMs('focus', s.settings), updatedAt: started }
    patch.sessions = [...s.sessions, session]
    patch.dirty = { ...s.dirty, [`session:${session.id}`]: true }
  }

  const next: Mode = s.mode === 'focus' ? (focusCount % s.settings.longEvery === 0 ? 'long' : 'short') : 'focus'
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

export function findRecord(s: Pick<State, 'tasks' | 'projects' | 'sessions'>, key: string) {
  const [kind, id] = key.split(':')
  const list = kind === 'task' ? s.tasks : kind === 'project' ? s.projects : s.sessions
  return (list as { id: string; updatedAt: number }[]).find((r) => r.id === id)
}
