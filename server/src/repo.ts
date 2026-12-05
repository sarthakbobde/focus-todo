import { z } from 'zod'

export const KINDS = ['task', 'project', 'session', 'goal', 'timer', 'prefs', 'unlock'] as const

export const changeSchema = z.object({
  kind: z.enum(KINDS),
  id: z.string().min(1).max(100),
  data: z.record(z.string(), z.unknown()),
  updatedAt: z.number().int().nonnegative(),
  deleted: z.boolean(),
})
export type Change = z.infer<typeof changeSchema>

export const syncRequestSchema = z.object({
  cursor: z.number().int().nonnegative(),
  changes: z.array(changeSchema).max(500),
})

// Client clocks are untrusted. A device with a wrong clock must not win every future conflict,
// so timestamps are capped at server-now + tolerance.
export const MAX_CLOCK_SKEW_MS = 5 * 60_000
export const PULL_LIMIT = 500

export interface SyncResult { cursor: number; hasMore: boolean; changes: Change[] }
// Returned instead of data when the client's cursor is older than what the server has purged:
// it may have missed deletions, so it must do a full resync.
export interface ResyncRequired { resync: true }

export interface PushSub { endpoint: string; p256dh: string; auth: string }
export interface DuePush { userId: string; title: string; body: string }

export interface RefreshRecord { tokenHash: string; userId: string; familyId: string; expiresAt: number }

// The whole persistence surface. server logic never touches SQL; swapping the database means
// implementing this interface (see sqlite.ts and postgres.ts, both run through the same tests).
export interface Repo {
  createUser(id: string, email: string, passwordHash: string): Promise<boolean> // false = email taken
  findUserByEmail(email: string): Promise<{ id: string; passwordHash: string } | null>
  sync(userId: string, cursor: number, changes: Change[]): Promise<SyncResult | ResyncRequired>
  /** Hard-delete tombstones last written more than `olderThanMs` ago. Returns rows removed. */
  purgeTombstones(olderThanMs: number): Promise<number>

  saveRefresh(r: RefreshRecord): Promise<void>
  findRefresh(tokenHash: string): Promise<(RefreshRecord & { usedAt: number | null }) | null>
  /** Atomically records first use. Exactly one of two concurrent callers gets `true`. */
  markRefreshUsed(tokenHash: string, now: number): Promise<boolean>
  revokeFamily(familyId: string): Promise<void>
  revokeUser(userId: string): Promise<void>
  purgeExpiredRefresh(now: number): Promise<number>

  // Web Push. A subscription is a browser's push endpoint; a job is "notify this user at time T" (one per user+key).
  savePushSub(userId: string, sub: PushSub): Promise<void>
  deletePushSub(endpoint: string): Promise<void>
  listPushSubs(userId: string): Promise<PushSub[]>
  schedulePush(userId: string, key: string, fireAt: number, title: string, body: string): Promise<void> // replaces
  cancelPush(userId: string, key: string): Promise<void>
  /** Atomically removes and returns jobs due at `now`. At-most-once: safe with several server instances. */
  claimDuePush(now: number, limit: number): Promise<DuePush[]>

  ping(): Promise<void>
  close(): Promise<void>
  /** Tests only. */
  reset(): Promise<void>
}

// Within one request keep only the newest write per record, so batch upserts never touch a row twice
// (Postgres rejects that) and the result does not depend on array order.
export function dedupe(changes: Change[], ceiling: number): Change[] {
  const m = new Map<string, Change>()
  for (const raw of changes) {
    const c = raw.updatedAt > ceiling ? { ...raw, updatedAt: ceiling } : raw
    const k = `${c.kind}\u0000${c.id}`
    const prev = m.get(k)
    if (!prev || c.updatedAt >= prev.updatedAt) m.set(k, c)
  }
  return [...m.values()]
}
