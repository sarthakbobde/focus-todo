import type { MergeResult } from './backup'
import { prepareAlerts } from './sound'
import { overtimeCandidate } from './overtime'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { appStorage } from './storage'
import { dayKey, defaultTimeZone, nextDueAfter } from './time'
import { computeProgress } from './game/quests'
import { recruitBlock } from './game/army'
import { battleReport } from './game/battle'
import { goldEarned } from './game/hero'
import { makeDemo } from './demo'
import { checkSession, overlapMessage, overlapping } from './sessions'
import { clampNotes, clampSubtasks, reset } from './taskDetails'
import { feedBlock, feedId, hatchBlock, hatchId, stableOf } from './game/pets'
import { GYMS, gymBlock, learnedMoves, MAX_MOVES, ORBS, STARTERS, wildsOf } from './game/critters'
import { beatenTrainers, critterGold, trainer, trainerState } from './game/trainers'
import { logTreeSet, seedTreeLog } from './game/trees'
import { CATALOG, SETTING_OF, balanceFor, inSeason, isOwned, itemFor, spendableGold, spendableXp, type Category } from './game/unlocks'
import type { Goal, Kind, Mode, Project, Repeat, Session, Settings, Subtask, Task, Unlock } from './types'

export interface RemoteChange { kind: Kind; id: string; data: Record<string, unknown>; updatedAt: number; deleted: boolean }

const uid = () => crypto.randomUUID()

export const DEFAULTS: Settings = {
  focusMin: 25, shortMin: 5, longMin: 15, longEvery: 4, autoStartNext: false, alarm: true, noise: 'off',
  accent: 'default', alarmSound: 'beep', treeSet: 'default',
  weapon: 'wooden', shield: 'wooden', armor: 'cloth', costume: 'none', stance: 'ready', face: 'calm', pet: '', mount: '',
  timeZone: defaultTimeZone(),
}
const INBOX: Project = { id: 'inbox', name: 'Inbox', updatedAt: 0 } // built in on every device, never synced

// A focus block abandoned (or a stopwatch finished) before this much time is noise, not a session.
const MIN_SESSION_MS = 60_000

export const modeMs = (mode: Mode, s: Settings) =>
  mode === 'stopwatch' ? 0 : (mode === 'focus' ? s.focusMin : mode === 'short' ? s.shortMin : s.longMin) * 60_000

export interface NewTask {
  title: string; projectId: string | null; estimate: number
  priority?: Task['priority']; dueDate?: string | null; repeat?: Repeat
}

// Timer fields that travel between devices as one record (kind 'timer', id 'current').
const TIMER_FIELDS = ['mode', 'status', 'endsAt', 'remainingMs', 'startedAt', 'resumedAt', 'focusCount', 'activeTaskId'] as const
// Settings that sync (kind 'prefs'). timeZone is deliberately per-device: it describes where the device is.
const PREF_FIELDS = ['focusMin', 'shortMin', 'longMin', 'longEvery', 'autoStartNext', 'alarm', 'noise', 'accent', 'alarmSound', 'treeSet', 'treeSetLog', 'weapon', 'shield', 'armor', 'costume', 'stance', 'face', 'heroView', 'pet', 'mount'] as const

interface State {
  projects: Project[]
  tasks: Task[]
  sessions: Session[]
  goals: Goal[]
  unlocks: Unlock[] // rewards bought with XP (append-only; see game/unlocks.ts)
  settings: Settings

  // Timer: we store *timestamps*, not a ticking counter. Remaining time is derived from the clock,
  // so it survives tab throttling and reloads, and can be shared with another device.
  activeTaskId: string | null
  mode: Mode
  status: 'idle' | 'running' | 'paused'
  endsAt: number | null // countdown modes, while running
  // Countdown modes: time left while idle/paused. Stopwatch: elapsed time banked before the current run.
  remainingMs: number
  resumedAt: number | null // stopwatch only: when the current run segment began
  startedAt: number | null // when the current focus block began (identifies the session)
  focusCount: number // focus blocks completed in total; drives the long-break cadence
  timerUpdatedAt: number
  prefsUpdatedAt: number

  // Sync bookkeeping. `dirty` = records changed locally and not yet acknowledged by the server.
  cursor: number
  resync: boolean // server asked for a full re-pull (we were offline past its tombstone retention)
  dirty: Record<string, true> // key: `${kind}:${id}`
  beginResync: () => void
  finishResync: () => void
  applyRemote: (changes: RemoteChange[], cursor: number) => void
  markSynced: (sent: { key: string; updatedAt: number }[]) => void
  markAllDirty: () => void
  resetData: () => void
  applyRestore: (m: MergeResult) => void // merge a parsed backup (see backup.ts); the changed records sync like any edit
  loadDemo: () => boolean // false when sample data is already loaded
  clearDemo: () => void

  addProject: (name: string) => void
  addTask: (t: NewTask) => void
  toggleTask: (id: string) => void
  removeTask: (id: string) => void
  updateTask: (id: string, patch: { title?: string; notes?: string; subtasks?: Subtask[] }) => void // clamps to the limits in taskDetails.ts
  setActiveTask: (id: string | null) => void
  // Hand-made sessions (forgot the timer, or worked without it). Return an error message, or null when it worked.
  logSession: (o: { taskId: string | null; startedAt: number; minutes: number }) => string | null
  editSession: (id: string, o: { taskId?: string | null; startedAt?: number; minutes?: number }) => string | null
  removeSession: (id: string) => void
  setDailyGoal: (metric: Goal['metric'], target: number) => void
  refundGold: () => number // undo every gold purchase (gear, army); returns the gold given back
  throwOrb: (encounterId: string, orbCost: number, hpLeft?: number, drowsy?: boolean) => boolean // false: no such pending encounter, unknown orb, or not enough gold
  setMoves: (critterId: string, moveIds: string[]) => boolean // false: not in your party, or a move it hasn't learned
  beatTrainer: (trainerId: string) => boolean // false: unknown, not reached yet, already beaten, or no critters
  chooseStarter: (familyId: string) => boolean // false once you already have a starter
  setLead: (critterId: string) => boolean
  challengeGym: (gymId: string) => boolean // true = you won the badge
  hatchPet: (species: string, potion: string) => boolean // false when you lack the egg or potion, or already have that pet
  feedPet: (key: string) => boolean // false when there is no food or it is already a mount
  buyUnlock: (itemId: string) => boolean // false when unknown, already owned, or not enough XP
  equip: (category: Category, key: string) => void
  updateSettings: (p: Partial<Settings>) => void

  setMode: (m: 'focus' | 'stopwatch') => void
  start: () => void
  keepGoing: () => boolean // continue the session that just ended as a stopwatch (see overtime.ts)
  pause: () => void
  reset: () => void
  skip: () => void
  complete: () => void
}

// Keys the server returned during an in-progress full resync. Deliberately NOT persisted: if the app is closed
// mid-resync we restart it from cursor 0 (see merge below), because a partial set would delete live records.
let resyncSeen: globalThis.Set<string> | null = null

type Set = (p: Partial<State> | ((s: State) => Partial<State>)) => void

// Every timer transition stamps the timer record so other devices can pick it up (LWW).
const touchTimer = (s: State): Partial<State> => ({
  timerUpdatedAt: bump(s.timerUpdatedAt),
  dirty: { ...s.dirty, 'timer:current': true },
})

/** While sample data is loaded, anything you buy or hatch is flagged as sample data too, so removing the sample data also removes what its gold paid for. */
const demoFlag = (s: Pick<State, 'tasks' | 'sessions' | 'projects'>) => ([...s.tasks, ...s.sessions, ...s.projects].some((x) => x.demo) ? { demo: true as const } : {})

export const elapsedMs = (s: Pick<State, 'status' | 'remainingMs' | 'resumedAt'>, now: number) =>
  s.remainingMs + (s.status === 'running' && s.resumedAt ? now - s.resumedAt : 0)

/** Spendable gold right now (the same sum the Hero tab shows). */
function goldBalance(s: State) {
  const goal = s.goals.find((g) => g.id === 'daily' && !g.deleted), data = { sessions: s.sessions, tasks: s.tasks, projects: s.projects }, today = dayKey(Date.now(), s.settings.timeZone)
  const { report: _report, ...xp } = computeProgress(data, s.settings.timeZone, goal, today)
  const loot = battleReport(data, s.settings.timeZone, goal, s.unlocks, today).loot + critterGold(s.unlocks)
  return spendableGold(goldEarned(xp, loot), s.unlocks)
}
/** Appends one of your own action records (an unlock) and marks it for sync. */
function addRecord(id: string, cost: number) {
  const s = useStore.getState(), u: Unlock = { id, cost, updatedAt: Math.max(Date.now(), (s.unlocks.find((x) => x.id === id)?.updatedAt ?? 0) + 1), ...demoFlag(s) }
  useStore.setState({ unlocks: [...s.unlocks.filter((x) => x.id !== id), u], dirty: { ...s.dirty, [`unlock:${id}`]: true } })
  return true
}

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      projects: [INBOX],
      tasks: [],
      sessions: [],
      goals: [],
      unlocks: [],
      settings: DEFAULTS,
      activeTaskId: null,
      mode: 'focus',
      status: 'idle',
      endsAt: null,
      remainingMs: DEFAULTS.focusMin * 60_000,
      resumedAt: null,
      startedAt: null,
      focusCount: 0,
      timerUpdatedAt: 0,
      prefsUpdatedAt: 0,
      cursor: 0,
      resync: false,
      dirty: {},

      beginResync: () => { resyncSeen = new Set(); set({ cursor: 0, resync: true }) },
      // After a full pull, anything that is clean locally but was NOT sent by the server was purged there
      // (deleted long ago): drop it. Dirty records are our own unsynced work and are kept and re-pushed.
      finishResync: () => {
        const seen = resyncSeen; resyncSeen = null
        set((s) => {
          if (!seen) return { resync: false }
          const keep = <T extends { id: string }>(kind: string, l: T[], protectedIds: string[] = []) =>
            l.filter((r) => seen.has(`${kind}:${r.id}`) || s.dirty[`${kind}:${r.id}`] || protectedIds.includes(r.id))
          return {
            tasks: keep('task', s.tasks), projects: keep('project', s.projects, ['inbox']), sessions: keep('session', s.sessions),
            goals: keep('goal', s.goals), unlocks: keep('unlock', s.unlocks), resync: false,
          }
        })
      },

      addProject: (name) =>
        set((s) => {
          const p: Project = { id: uid(), name, updatedAt: Date.now() }
          return { projects: [...s.projects, p], dirty: { ...s.dirty, [`project:${p.id}`]: true } }
        }),
      addTask: ({ title, projectId, estimate, priority = 0, dueDate = null, repeat = 'none' }) =>
        set((s) => {
          const now = Date.now()
          const t: Task = {
            id: uid(), title, projectId, estimate, priority, dueDate, repeat,
            completed: false, completedAt: null, createdAt: now, updatedAt: now,
          }
          return { tasks: [...s.tasks, t], dirty: { ...s.dirty, [`task:${t.id}`]: true } }
        }),
      toggleTask: (id) =>
        set((s) => {
          const now = Date.now()
          const cur = s.tasks.find((t) => t.id === id)
          if (!cur) return {}
          const completing = !cur.completed
          let tasks = s.tasks.map((t) =>
            t.id === id ? { ...t, completed: completing, completedAt: completing ? now : null, updatedAt: bump(t.updatedAt) } : t,
          )
          const dirty: Record<string, true> = { ...s.dirty, [`task:${id}`]: true }

          // Recurring: completing creates the next occurrence. Its id is derived from (task, due date), so two
          // devices completing the same task offline produce the same record instead of two duplicates.
          if (completing && cur.repeat && cur.repeat !== 'none' && cur.dueDate) {
            const due = nextDueAfter(cur.dueDate, cur.repeat, dayKey(now, s.settings.timeZone))
            const nid = `${cur.id.split(':next:')[0]}:next:${due}`
            const fresh: Task = { ...cur, id: nid, dueDate: due, completed: false, completedAt: null, createdAt: now, updatedAt: now, ...(cur.subtasks ? { subtasks: reset(cur.subtasks) } : {}) }
            const have = tasks.find((t) => t.id === nid)
            if (!have) { tasks = [...tasks, fresh]; dirty[`task:${nid}`] = true }
            else if (have.deleted) { // an earlier tick was undone (which removed it): bring it back instead of losing the recurrence
              tasks = tasks.map((t) => (t.id === nid ? { ...fresh, updatedAt: bump(t.updatedAt) } : t)); dirty[`task:${nid}`] = true
            }
          }
          // Un-ticking takes back the next occurrence that tick created, as long as nobody has worked on it, so a slip does not leave two copies.
          if (!completing && cur.repeat && cur.repeat !== 'none' && cur.dueDate) {
            const nid = `${cur.id.split(':next:')[0]}:next:${nextDueAfter(cur.dueDate, cur.repeat, dayKey(cur.completedAt ?? now, s.settings.timeZone))}`
            const nxt = tasks.find((t) => t.id === nid)
            const worked = s.sessions.some((x) => x.taskId === nid && !x.deleted)
            if (nxt && !nxt.deleted && !nxt.completed && !worked) {
              tasks = tasks.map((t) => (t.id === nid ? { ...t, deleted: true, updatedAt: bump(t.updatedAt) } : t)); dirty[`task:${nid}`] = true
            }
          }
          return { tasks, dirty }
        }),
      updateTask: (id, patch) =>
        set((s) => ({
          tasks: s.tasks.map((t) => {
            if (t.id !== id || t.deleted) return t
            const next: Task = { ...t, updatedAt: bump(t.updatedAt) }
            if (patch.title !== undefined && patch.title.trim()) next.title = patch.title.trim()
            if (patch.notes !== undefined) { if (patch.notes) next.notes = clampNotes(patch.notes); else delete next.notes }
            if (patch.subtasks !== undefined) { const l = clampSubtasks(patch.subtasks); if (l.length) next.subtasks = l; else delete next.subtasks }
            return next
          }),
          dirty: { ...s.dirty, [`task:${id}`]: true },
        })),
      // Soft delete: the tombstone must sync so other devices delete it too.
      removeTask: (id) =>
        set((s) => ({
          tasks: s.tasks.map((t) => (t.id === id ? { ...t, deleted: true, updatedAt: bump(t.updatedAt) } : t)),
          dirty: { ...s.dirty, [`task:${id}`]: true },
          ...(s.activeTaskId === id ? { activeTaskId: null, ...touchTimer(s) } : {}),
        })),
      setActiveTask: (id) => set((s) => ({ activeTaskId: id, ...touchTimer(s) })),
      // Sessions are the source of truth for XP, streaks, the forest, battles and drops, so these only append or edit a session
      // record (random id for manual ones; the deterministic focus-<start> id belongs to the timer). Everything else re-derives.
      logSession: ({ taskId, startedAt, minutes }) => {
        const bad = checkSession(startedAt, minutes, Date.now())
        if (bad) return bad
        const clash = overlapping(get().sessions, startedAt!, minutes)
        if (clash) return overlapMessage(clash, get().settings.timeZone)
        const id = `manual-${uid()}`, now = Date.now()
        const session: Session = { id, taskId, startedAt, durationMs: minutes * 60_000, status: 'completed', updatedAt: now }
        set((s) => ({ sessions: [...s.sessions, session], dirty: { ...s.dirty, [`session:${id}`]: true } }))
        return null
      },
      editSession: (id, o) => {
        const cur = get().sessions.find((x) => x.id === id && !x.deleted)
        if (!cur) return 'That session no longer exists.'
        const startedAt = o.startedAt ?? cur.startedAt, minutes = o.minutes ?? Math.round(cur.durationMs / 60_000)
        const bad = checkSession(startedAt, minutes, Date.now())
        if (bad) return bad
        const clash = overlapping(get().sessions, startedAt, minutes, id)
        if (clash) return overlapMessage(clash, get().settings.timeZone)
        set((s) => ({
          sessions: s.sessions.map((x) => (x.id === id ? { ...x, startedAt, durationMs: minutes * 60_000, taskId: o.taskId === undefined ? x.taskId : o.taskId, updatedAt: bump(x.updatedAt) } : x)),
          dirty: { ...s.dirty, [`session:${id}`]: true },
        }))
        return null
      },
      removeSession: (id) =>
        set((s) => ({ sessions: s.sessions.map((x) => (x.id === id ? { ...x, deleted: true, updatedAt: bump(x.updatedAt) } : x)), dirty: { ...s.dirty, [`session:${id}`]: true } })),
      setDailyGoal: (metric, target) =>
        set((s) => {
          const prev = s.goals.find((g) => g.id === 'daily')
          const goal: Goal = { id: 'daily', metric, target, updatedAt: bump(prev?.updatedAt ?? 0) }
          return { goals: [...s.goals.filter((g) => g.id !== 'daily'), goal], dirty: { ...s.dirty, 'goal:daily': true } }
        }),

      // Spend XP (cosmetics) or gold (hero gear). The balance is derived (total XP minus what is already spent), so this just checks it and appends a
      // purchase record. Two devices buying the same item write the same record id, which merges into one purchase.
      buyUnlock: (itemId) => {
        const s = get()
        const item = CATALOG.find((i) => i.id === itemId)
        if (!item || item.cost <= 0 || isOwned(item, s.unlocks) || recruitBlock(item, s.unlocks)) return false
        if (!inSeason(item, dayKey(Date.now(), s.settings.timeZone))) return false // a limited edition, out of season
        const goal = s.goals.find((g) => g.id === 'daily' && !g.deleted)
        const data = { sessions: s.sessions, tasks: s.tasks, projects: s.projects }, today = dayKey(Date.now(), s.settings.timeZone)
        const { report: _report, ...xp } = computeProgress(data, s.settings.timeZone, goal, today)
        const loot = battleReport(data, s.settings.timeZone, goal, s.unlocks, today).loot + critterGold(s.unlocks) // gold from battles, gym badges and road trainers
        const balances = { xp: spendableXp(xp.total, s.unlocks), gold: spendableGold(goldEarned(xp, loot), s.unlocks) }
        if (balanceFor(item, balances) < item.cost) return false
        const u: Unlock = { id: item.id, cost: item.cost, updatedAt: Date.now(), ...demoFlag(s) }
        set({ unlocks: [...s.unlocks.filter((x) => x.id !== u.id), u], dirty: { ...s.dirty, [`unlock:${u.id}`]: true } })
        return true
      },
      // For when your gold is stuck at 0 because you spent more than you now earn (typically after removing old sample data): give every gold purchase back.
      refundGold: () => {
        const s = get(), now = Date.now(), gold = s.unlocks.filter((u) => !u.deleted && CATALOG.find((i) => i.id === u.id)?.currency === 'gold')
        if (!gold.length) return 0
        const ids = new globalThis.Set(gold.map((u) => u.id)), dirty = { ...s.dirty }
        gold.forEach((u) => { dirty[`unlock:${u.id}`] = true })
        set({ unlocks: s.unlocks.map((u) => (ids.has(u.id) ? { ...u, deleted: true, updatedAt: Math.max(now, u.updatedAt + 1) } : u)), dirty })
        return gold.reduce((a, u) => a + u.cost, 0)
      },
      // Pets: only your own actions are stored (cost-0 records); eggs, potions and food are derived from sessions (game/pets.ts).
      // Critters (game/critters.ts): encounters are derived from sessions; only your throws, lead choice and gym wins are stored.
      throwOrb: (encounterId, orbCost, hpLeft, drowsy) => {
        const s = get(), w = wildsOf(s.sessions, s.unlocks)
        if (!w.pending.some((e) => e.id === encounterId) || !ORBS.some((o) => o.cost === orbCost)) return false
        if (orbCost > 0 && goldBalance(s) < orbCost) return false
        const hp = Math.round(hpLeft ?? 100)
        if (hp >= 1 && hp <= 100 && (hp < 100 || drowsy) && w.lead) addRecord(`weak:${encounterId}:${hp}${drowsy ? ':z' : ''}`, 0) // only a battle with your lead can wear it down
        return addRecord(`wild:${encounterId}`, orbCost)
      },
      setMoves: (critterId, moveIds) => {
        const s = get(), c = wildsOf(s.sessions, s.unlocks).party.find((x) => x.id === critterId)
        if (!c || moveIds.length < 1 || moveIds.length > MAX_MOVES || new Set(moveIds).size !== moveIds.length) return false
        const known = learnedMoves(c.family, c.level); if (!moveIds.every((id) => known.includes(id))) return false
        return addRecord(`moves:${critterId}:${moveIds.join(',')}`, 0)
      },
      beatTrainer: (trainerId) => {
        const s = get(), t = trainer(trainerId), goal = s.goals.find((g) => g.id === 'daily' && !g.deleted), today = dayKey(Date.now(), s.settings.timeZone)
        if (!t || !wildsOf(s.sessions, s.unlocks).party.length) return false
        const minutes = computeProgress({ sessions: s.sessions, tasks: s.tasks, projects: s.projects }, s.settings.timeZone, goal, today).focusMinutes
        if (trainerState(t, minutes, beatenTrainers(s.unlocks)) !== 'waiting') return false
        return addRecord(`trainer:${trainerId}`, 0)
      },
      chooseStarter: (familyId) => {
        const s = get()
        if (!STARTERS.includes(familyId as never) || s.unlocks.some((u) => !u.deleted && u.id.startsWith('starter:'))) return false
        return addRecord(`starter:${familyId}`, 0)
      },
      setLead: (critterId) => {
        const s = get(), w = wildsOf(s.sessions, s.unlocks)
        if (!w.party.some((c) => c.id === critterId)) return false
        return addRecord(`lead:${critterId}`, 0)
      },
      challengeGym: (gymId) => {
        const s = get(), w = wildsOf(s.sessions, s.unlocks), gym = GYMS.find((g) => g.id === gymId)
        const goal = s.goals.find((g) => g.id === 'daily' && !g.deleted), today = dayKey(Date.now(), s.settings.timeZone)
        const minutes = computeProgress({ sessions: s.sessions, tasks: s.tasks, projects: s.projects }, s.settings.timeZone, goal, today).focusMinutes
        if (!gym || gymBlock(gym, w.lead, minutes, w.badges)) return false
        return addRecord(`gym:${gymId}`, 0)
      },
      hatchPet: (species, potion) => {
        const s = get(), st = stableOf(s.sessions, s.unlocks, s.settings.timeZone)
        if (hatchBlock(st, species, potion)) return false
        const u: Unlock = { id: hatchId(species, potion), cost: 0, updatedAt: Date.now(), ...demoFlag(s) }
        set({ unlocks: [...s.unlocks.filter((x) => x.id !== u.id), u], dirty: { ...s.dirty, [`unlock:${u.id}`]: true } })
        return true
      },
      feedPet: (key) => {
        const s = get(), st = stableOf(s.sessions, s.unlocks, s.settings.timeZone)
        if (feedBlock(st, key) || !st.nextFood) return false
        const u: Unlock = { id: feedId(st.nextFood, key), cost: 0, updatedAt: Date.now(), ...demoFlag(s) }
        set({ unlocks: [...s.unlocks.filter((x) => x.id !== u.id), u], dirty: { ...s.dirty, [`unlock:${u.id}`]: true } })
        return true
      },
      equip: (category, key) => {
        const s = get()
        const item = itemFor(category, key)
        if (!item || !isOwned(item, s.unlocks)) return // you can only equip what you own
        s.updateSettings({ [SETTING_OF[category]]: key } as Partial<Settings>)
      },

      applyRemote: (changes, cursor) =>
        set((s) => {
          const lists: Record<'task' | 'project' | 'session' | 'goal' | 'unlock', { id: string; updatedAt: number }[]> = {
            task: [...s.tasks], project: [...s.projects], session: [...s.sessions], goal: [...s.goals], unlock: [...s.unlocks],
          }
          let extra: Partial<State> = {}
          for (const c of changes) {
            const key = `${c.kind}:${c.id}`
            resyncSeen?.add(key)
            // Dirty local edit: keep it unless the server copy is newer (LWW). Clean local copy: the server is
            // the source of truth, which also adopts the server's clamped timestamp for records we just pushed.
            const skip = (local: number) => (s.dirty[key] ? local >= c.updatedAt : local === c.updatedAt)

            if (c.kind === 'timer') {
              if (skip(s.timerUpdatedAt)) continue
              const d = c.data as Partial<State>
              extra = { ...extra, ...pick(d, TIMER_FIELDS), timerUpdatedAt: c.updatedAt }
              continue
            }
            if (c.kind === 'prefs') {
              if (skip(s.prefsUpdatedAt)) continue
              extra = { ...extra, settings: { ...s.settings, ...pick(c.data as Partial<Settings>, PREF_FIELDS) }, prefsUpdatedAt: c.updatedAt }
              continue
            }
            const list = lists[c.kind as keyof typeof lists]
            if (!list) continue // unknown kind from a newer server: ignore rather than crash
            const i = list.findIndex((r) => r.id === c.id)
            if (i >= 0 && skip(list[i].updatedAt)) continue
            const rec = { ...c.data, id: c.id, updatedAt: c.updatedAt, deleted: c.deleted }
            if (i >= 0) list[i] = rec
            else list.push(rec)
          }
          // Synced timer lengths must also refresh an idle countdown, exactly as editing them locally does.
          const fin = { mode: s.mode, status: s.status, ...pick(extra, ['mode', 'status']) } as Pick<State, 'mode' | 'status'>
          const settings = (extra.settings ?? s.settings) as Settings
          if (extra.settings && fin.status === 'idle' && fin.mode !== 'stopwatch' && !('remainingMs' in extra)) {
            extra = { ...extra, remainingMs: modeMs(fin.mode, settings) }
          }
          return {
            tasks: lists.task as Task[], projects: lists.project as Project[],
            sessions: lists.session as Session[], goals: lists.goal as Goal[], unlocks: lists.unlock as Unlock[], ...extra, cursor,
          }
        }),
      // Clear dirty only if the record has not been edited again while the request was in flight.
      markSynced: (sent) =>
        set((s) => {
          const dirty = { ...s.dirty }
          for (const { key, updatedAt } of sent) {
            resyncSeen?.add(key) // acknowledged by the server, so it exists there: never prune it in finishResync
            const rec = findRecord(s, key)
            if (!rec || rec.updatedAt === updatedAt) delete dirty[key]
          }
          return { dirty }
        }),
      // Sample data lives only on this device: it is flagged demo, never serialized for sync, and removed (not tombstoned) in one go.
      loadDemo: () => {
        const s = get()
        if ([...s.tasks, ...s.sessions, ...s.projects].some((x) => x.demo)) return false
        const d = makeDemo(Date.now(), s.settings.timeZone)
        set({ projects: [...s.projects, ...d.projects], tasks: [...s.tasks, ...d.tasks], sessions: [...s.sessions, ...d.sessions] })
        return true
      },
      clearDemo: () =>
        set((s) => {
          // Purchases, hatchings and feedings made WHILE sample data was loaded are sample data too: the gold and drops that paid for them go away with it.
          const gone = new Set([...s.tasks, ...s.sessions, ...s.projects, ...s.unlocks].filter((x) => x.demo).map((x) => x.id))
          const dirty = Object.fromEntries(Object.entries(s.dirty).filter(([k]) => !gone.has(k.slice(k.indexOf(':') + 1))))
          return {
            tasks: s.tasks.filter((x) => !x.demo), sessions: s.sessions.filter((x) => !x.demo), unlocks: s.unlocks.filter((x) => !x.demo), projects: s.projects.filter((x) => !x.demo), dirty: dirty as Record<string, true>,
            ...(s.activeTaskId && gone.has(s.activeTaskId) ? { activeTaskId: null, ...touchTimer(s) } : {}),
          }
        }),
      markAllDirty: () =>
        set((s) => {
          const dirty: Record<string, true> = {}
          s.tasks.forEach((t) => (dirty[`task:${t.id}`] = true))
          s.sessions.forEach((x) => (dirty[`session:${x.id}`] = true))
          s.goals.forEach((g) => (dirty[`goal:${g.id}`] = true))
          s.unlocks.forEach((u) => (dirty[`unlock:${u.id}`] = true))
          s.projects.forEach((p) => p.id !== 'inbox' && (dirty[`project:${p.id}`] = true))
          if (s.timerUpdatedAt > 0) dirty['timer:current'] = true
          if (s.prefsUpdatedAt > 0) dirty['prefs:main'] = true
          return { dirty, cursor: 0 }
        }),
      // Called on logout so the next account never inherits this account's data.
      applyRestore: (m) =>
        set((s) => {
          const settings = m.prefs ? { ...s.settings, ...pick(m.prefs, PREF_FIELDS) } : s.settings
          return {
            projects: m.projects, tasks: m.tasks, sessions: m.sessions, unlocks: m.unlocks, goals: m.goals, settings,
            dirty: { ...s.dirty, ...m.dirty, ...(m.prefs ? { 'prefs:main': true as const } : {}) },
            ...(m.prefs ? { prefsUpdatedAt: Date.now() } : {}),
          }
        }),
      resetData: () =>
        set({
          tasks: [], sessions: [], goals: [], unlocks: [], projects: [INBOX], dirty: {}, cursor: 0, activeTaskId: null,
          timerUpdatedAt: 0, prefsUpdatedAt: 0, resync: false, mode: 'focus', status: 'idle', endsAt: null, resumedAt: null, startedAt: null,
          remainingMs: DEFAULTS.focusMin * 60_000, focusCount: 0,
        }),

      updateSettings: (p) =>
        set((s) => {
          const settings = { ...s.settings, ...p }
          if (p.treeSet !== undefined && p.treeSet !== s.settings.treeSet) settings.treeSetLog = logTreeSet(s.settings.treeSetLog ?? seedTreeLog(s.settings.treeSet, s.unlocks), s.settings.treeSet, p.treeSet, Date.now())
          const synced = Object.keys(p).some((k) => k !== 'timeZone')
          return {
            settings,
            ...(s.status === 'idle' && s.mode !== 'stopwatch' ? { remainingMs: modeMs(s.mode, settings) } : {}),
            ...(synced ? { prefsUpdatedAt: bump(s.prefsUpdatedAt), dirty: { ...s.dirty, 'prefs:main': true } } : {}),
          }
        }),

      setMode: (m) => {
        const s = get()
        if (s.status !== 'idle') return // switching mid-session would silently discard it
        set({ mode: m, remainingMs: modeMs(m, s.settings), endsAt: null, resumedAt: null, startedAt: null, ...touchTimer(s) })
      },
      start: () => {
        const s = get()
        if (s.status === 'running') return
        prepareAlerts() // audio + notification permission need a user gesture; start() is always one
        const now = Date.now()
        set({
          status: 'running',
          endsAt: s.mode === 'stopwatch' ? null : now + s.remainingMs,
          resumedAt: s.mode === 'stopwatch' ? now : null,
          startedAt: s.mode === 'focus' || s.mode === 'stopwatch' ? (s.startedAt ?? now) : null,
          ...touchTimer(s),
        })
      },
      keepGoing: () => {
        const s = get(), now = Date.now(), last = overtimeCandidate(s.sessions, s.mode, s.status, now)
        if (!last) return false
        prepareAlerts()
        // Same start time and same id as the finished session, so finishing the stopwatch rewrites that session with its full length.
        set({ mode: 'stopwatch', status: 'running', startedAt: last.startedAt, remainingMs: now - last.startedAt, resumedAt: now, endsAt: null, activeTaskId: last.taskId ?? s.activeTaskId, focusCount: Math.max(0, s.focusCount - 1), ...touchTimer(s) })
        return true
      },
      pause: () => {
        const s = get()
        if (s.status !== 'running') return
        const now = Date.now()
        if (s.mode === 'stopwatch') set({ status: 'paused', resumedAt: null, remainingMs: elapsedMs(s, now), ...touchTimer(s) })
        else if (s.endsAt != null) set({ status: 'paused', endsAt: null, remainingMs: Math.max(0, s.endsAt - now), ...touchTimer(s) })
      },
      reset: () => {
        const s = get()
        set({
          ...abandonPatch(s),
          status: 'idle', endsAt: null, resumedAt: null, startedAt: null, remainingMs: modeMs(s.mode, s.settings),
          ...touchTimer({ ...s, ...abandonPatch(s) } as State),
        })
      },
      skip: () => (get().mode === 'stopwatch' ? get().reset() : advance(set, get, false)),
      complete: () => advance(set, get, true),
    }),
    {
      name: 'focus-todo-v1',
      version: 5,
      storage: createJSONStorage(() => appStorage),
      migrate: (old, version) => migrate(old as Record<string, any>, version) as unknown as State,
      // Persisted state from older versions may lack newer settings keys: layer it over the defaults.
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<State>
        if (p.resync) { resyncSeen = new globalThis.Set(); p.cursor = 0 } // interrupted resync: start over
        return { ...current, ...p, settings: { ...current.settings, ...p.settings } }
      },
    },
  ),
)

function pick<T extends object>(o: T, keys: readonly string[]): Partial<T> {
  const out: Record<string, unknown> = {}
  for (const k of keys) if (k in o) out[k] = (o as Record<string, unknown>)[k]
  return out as Partial<T>
}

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
  if (version < 4) {
    // v4: synced timer + prefs, recurring tasks, stopwatch. New settings keys come from merge() defaults.
    s = { ...s, resumedAt: null, timerUpdatedAt: 0, prefsUpdatedAt: 0, tasks: (s.tasks ?? []).map((t: any) => ({ repeat: 'none', ...t })) }
  }
  if (version < 5) {
    // v5: rewards. Nothing bought yet; the equipped-cosmetic settings come from merge() defaults.
    s = { ...s, unlocks: s.unlocks ?? [] }
  }
  return s
}

// If a focus block is abandoned (reset/skip) after real effort, keep a record of it.
// Reports count only 'completed', but abandoned sessions measure interruptions.
function abandonPatch(s: State): Partial<State> {
  if (s.mode !== 'focus' || s.status === 'idle' || s.startedAt == null) return {}
  const left = s.status === 'running' && s.endsAt ? Math.max(0, s.endsAt - Date.now()) : s.remainingMs
  const elapsed = modeMs('focus', s.settings) - left
  if (elapsed < MIN_SESSION_MS) return {}
  const session: Session = {
    id: `focus-${s.startedAt}-x`, taskId: s.activeTaskId, startedAt: s.startedAt, durationMs: elapsed,
    status: 'abandoned', updatedAt: s.startedAt,
  }
  return { sessions: [...s.sessions.filter((x) => x.id !== session.id), session], dirty: { ...s.dirty, [`session:${session.id}`]: true } }
}

function advance(set: Set, get: () => State, record: boolean) {
  const s = get()
  const now = Date.now()

  // Stopwatch: "complete" = Finish. Log the elapsed time as a session and go back to idle (no breaks).
  if (s.mode === 'stopwatch') {
    const elapsed = elapsedMs(s, now)
    let patch: Partial<State> = {}
    if (record && s.startedAt != null && elapsed >= MIN_SESSION_MS) {
      const session: Session = { id: `focus-${s.startedAt}`, taskId: s.activeTaskId, startedAt: s.startedAt, durationMs: elapsed, status: 'completed', updatedAt: s.startedAt }
      patch = { sessions: [...s.sessions.filter((x) => x.id !== session.id), session], dirty: { ...s.dirty, [`session:${session.id}`]: true } }
    }
    // Finishing an extended pomodoro (it rewrites a session that already existed): go back to the Pomodoro timer, not the stopwatch.
    const extended = patch.sessions != null && s.sessions.some((x) => x.id === `focus-${s.startedAt}` && !x.deleted)
    set({ ...patch, status: 'idle', endsAt: null, resumedAt: null, startedAt: null, remainingMs: extended ? modeMs('focus', s.settings) : 0, ...(extended ? { mode: 'focus' as Mode, focusCount: s.focusCount + 1 } : {}), ...touchTimer({ ...s, ...patch } as State) })
    return
  }

  let { focusCount } = s
  let patch: Partial<State> = {}

  if (s.mode === 'focus' && record) {
    focusCount += 1
    const started = s.startedAt ?? now
    // Deterministic id: if two devices both see the shared timer run out, they write the SAME session, not two.
    const session: Session = {
      // Never more than the wall time from start to the end of the countdown: changing "Focus length" mid-session must not add focus you did not do.
      id: `focus-${started}`, taskId: s.activeTaskId, startedAt: started, durationMs: Math.max(MIN_SESSION_MS, Math.min(modeMs('focus', s.settings), (s.endsAt ?? now) - started)),
      status: 'completed', updatedAt: started,
    }
    patch = { sessions: [...s.sessions.filter((x) => x.id !== session.id), session], dirty: { ...s.dirty, [`session:${session.id}`]: true } }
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
    // Chain from the previous end so two devices auto-starting compute the same next window.
    endsAt: auto ? (s.endsAt ?? now) + ms : null,
    resumedAt: null,
    remainingMs: ms,
    startedAt: auto && next === 'focus' ? (s.endsAt ?? now) : null,
    ...touchTimer({ ...s, ...patch } as State),
  })
}

// Guarantee a strictly increasing updatedAt even if two edits land in the same millisecond
// (or the device clock stepped backwards), otherwise LWW could drop the second edit.
const bump = (prev: number) => Math.max(Date.now(), prev + 1)

type Syncable = Pick<State, 'tasks' | 'projects' | 'sessions' | 'goals' | 'unlocks' | 'timerUpdatedAt' | 'prefsUpdatedAt'>

export function findRecord(s: Syncable, key: string) {
  const kind = key.slice(0, key.indexOf(':'))
  if (kind === 'timer') return { id: 'current', updatedAt: s.timerUpdatedAt }
  if (kind === 'prefs') return { id: 'main', updatedAt: s.prefsUpdatedAt }
  const list = kind === 'task' ? s.tasks : kind === 'project' ? s.projects : kind === 'goal' ? s.goals : kind === 'unlock' ? s.unlocks : s.sessions
  const rid = key.slice(kind.length + 1) // ids may themselves contain ':' (recurring tasks)
  return (list as { id: string; updatedAt: number }[]).find((r) => r.id === rid)
}

// What goes over the wire for a dirty key.
export function serialize(s: State, key: string): RemoteChange | null {
  const kind = key.split(':')[0] as Kind
  const rec = findRecord(s, key)
  if (!rec || (rec as { demo?: boolean }).demo) return null // sample data never leaves this device
  if (kind === 'timer') return { kind, id: 'current', data: pick(s as unknown as Record<string, unknown>, TIMER_FIELDS), updatedAt: s.timerUpdatedAt, deleted: false }
  if (kind === 'prefs') return { kind, id: 'main', data: pick(s.settings as unknown as Record<string, unknown>, PREF_FIELDS), updatedAt: s.prefsUpdatedAt, deleted: false }
  const { id, updatedAt, deleted, ...data } = rec as typeof rec & { deleted?: boolean }
  return { kind, id, data, updatedAt, deleted: !!deleted }
}

export const todayKey = (tz: string) => dayKey(Date.now(), tz)
