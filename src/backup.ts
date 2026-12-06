// Backup and restore as one plain JSON file. Pure functions (no browser APIs), so they are easy to test.
// A backup holds your own records (tasks, sessions, projects, purchases, goals, preferences). Sample data and the built-in Inbox
// are left out. Restoring MERGES: a record is only added or replaced when the backup's copy is newer, so restoring can never
// destroy newer work, and it is safe to restore twice.
import type { Goal, Project, Session, Settings, Task, Unlock } from './types'

export const BACKUP_FORMAT = 1
export interface BackupData { projects: Project[]; tasks: Task[]; sessions: Session[]; unlocks: Unlock[]; goals: Goal[]; settings: Partial<Settings> }
export interface Backup { app: 'focus-todo'; format: number; schema: number; exportedAt: number; data: BackupData }
export interface Source extends Omit<BackupData, 'settings'> { settings: Settings; prefsUpdatedAt: number }

const own = <T extends { demo?: boolean }>(list: T[]) => list.filter((x) => !x.demo)

export function makeBackup(s: Source, schema: number, now = Date.now()): Backup {
  return {
    app: 'focus-todo', format: BACKUP_FORMAT, schema, exportedAt: now,
    data: { projects: own(s.projects).filter((p) => p.id !== 'inbox'), tasks: own(s.tasks), sessions: own(s.sessions), unlocks: own(s.unlocks), goals: s.goals, settings: s.settings },
  }
}

export const backupFilename = (now = Date.now()) => `focus-todo-backup-${new Date(now).toISOString().slice(0, 10)}.json`

export type Parsed = { ok: true; backup: Backup } | { ok: false; error: string }
const isRec = (x: unknown): x is { id: string; updatedAt: number } => !!x && typeof x === 'object' && typeof (x as { id?: unknown }).id === 'string' && Number.isFinite((x as { updatedAt?: unknown }).updatedAt)

/** Reads and checks a backup file's text. Never throws. */
export function parseBackup(text: string, currentSchema: number): Parsed {
  let raw: any
  try { raw = JSON.parse(text) } catch { return { ok: false, error: 'That file is not valid JSON.' } }
  if (!raw || raw.app !== 'focus-todo' || typeof raw.data !== 'object' || raw.data === null) return { ok: false, error: 'That is not a Focus Todo backup file.' }
  if (typeof raw.format !== 'number' || raw.format > BACKUP_FORMAT) return { ok: false, error: 'This backup was made by a newer version of the app. Update the app first.' }
  const schema = Number(raw.schema)
  if (!Number.isInteger(schema) || schema < 1) return { ok: false, error: 'The backup has no version number.' }
  if (schema > currentSchema) return { ok: false, error: 'This backup was made by a newer version of the app. Update the app first.' }
  const d = raw.data, lists = ['projects', 'tasks', 'sessions', 'unlocks', 'goals'] as const
  const data: BackupData = { projects: [], tasks: [], sessions: [], unlocks: [], goals: [], settings: d.settings && typeof d.settings === 'object' ? d.settings : {} }
  for (const k of lists) {
    const list = d[k] ?? []
    if (!Array.isArray(list)) return { ok: false, error: `The backup's ${k} are damaged.` }
    ;(data[k] as unknown[]) = list.filter(isRec) // records without an id or timestamp are dropped, not trusted
  }
  return { ok: true, backup: { app: 'focus-todo', format: raw.format, schema, exportedAt: Number(raw.exportedAt) || 0, data } }
}

export interface MergeResult {
  projects: Project[]; tasks: Task[]; sessions: Session[]; unlocks: Unlock[]; goals: Goal[]
  dirty: Record<string, true> // everything that changed, so it syncs to your other devices
  added: number; updated: number
  prefs: Partial<Settings> | null // applied only on a device that has never saved preferences
}

function mergeList<T extends { id: string; updatedAt: number }>(cur: T[], inc: T[], kind: string, dirty: Record<string, true>, tally: { added: number; updated: number }): T[] {
  const byId = new Map(cur.map((r) => [r.id, r]))
  const out = cur.slice()
  for (const r of inc) {
    const e = byId.get(r.id)
    if (!e) { out.push(r); tally.added++; dirty[`${kind}:${r.id}`] = true }
    else if (r.updatedAt > e.updatedAt && !(e as { demo?: boolean }).demo) { out[out.indexOf(e)] = r; tally.updated++; dirty[`${kind}:${r.id}`] = true }
  }
  return out
}

/** What restoring `backup` onto `cur` would do. Does not touch anything: the caller applies the result. */
export function mergeBackup(cur: Source, backup: Backup): MergeResult {
  const dirty: Record<string, true> = {}, tally = { added: 0, updated: 0 }, d = backup.data
  const projects = mergeList(cur.projects, d.projects.filter((p) => p.id !== 'inbox'), 'project', dirty, tally)
  const tasks = mergeList(cur.tasks, d.tasks, 'task', dirty, tally)
  const sessions = mergeList(cur.sessions, d.sessions, 'session', dirty, tally)
  const unlocks = mergeList(cur.unlocks, d.unlocks, 'unlock', dirty, tally)
  const goals = mergeList(cur.goals, d.goals, 'goal', dirty, tally)
  return { projects, tasks, sessions, unlocks, goals, dirty, ...tally, prefs: cur.prefsUpdatedAt === 0 && Object.keys(d.settings).length ? d.settings : null }
}

/** A readable summary for the confirmation step. */
export const describeBackup = (b: Backup) => {
  const live = <T extends { deleted?: boolean }>(l: T[]) => l.filter((x) => !x.deleted).length, x = b.data
  return `${live(x.tasks)} tasks, ${live(x.sessions)} sessions, ${live(x.projects)} projects, ${live(x.unlocks)} purchases` + (b.exportedAt ? `, saved ${new Date(b.exportedAt).toLocaleString()}` : '')
}
