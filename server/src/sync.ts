import { z } from 'zod'
import type { Db } from './db.js'

export const KINDS = ['task', 'project', 'session', 'goal', 'timer', 'prefs'] as const

// Client clocks are untrusted. A device with a wrong clock must not be able to win every
// future conflict, so timestamps are capped at server-now + tolerance.
export const MAX_CLOCK_SKEW_MS = 5 * 60_000

export const changeSchema = z.object({
  kind: z.enum(KINDS),
  id: z.string().min(1).max(64),
  data: z.record(z.string(), z.unknown()),
  updatedAt: z.number().int().nonnegative(),
  deleted: z.boolean(),
})
export type Change = z.infer<typeof changeSchema>

export const syncRequestSchema = z.object({
  cursor: z.number().int().nonnegative(),
  changes: z.array(changeSchema).max(500),
})

const PULL_LIMIT = 500

export function sync(db: Db, userId: string, cursor: number, changes: Change[]) {
  // One transaction: the per-user seq bump is serialised by the row write lock,
  // so seq order == commit order. (A global sequence would NOT guarantee this on
  // Postgres: a lower seq can commit after a higher one and a client would skip it.)
  db.exec('BEGIN IMMEDIATE')
  try {
    const bump = db.prepare('UPDATE users SET seq = seq + 1 WHERE id = ? RETURNING seq')
    const existing = db.prepare('SELECT updated_at FROM records WHERE user_id=? AND kind=? AND id=?')
    const upsert = db.prepare(`
      INSERT INTO records (user_id, kind, id, data, updated_at, deleted, seq)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (user_id, kind, id) DO UPDATE SET
        data = excluded.data, updated_at = excluded.updated_at,
        deleted = excluded.deleted, seq = excluded.seq`)

    const ceiling = Date.now() + MAX_CLOCK_SKEW_MS
    for (const raw of changes) {
      const c = raw.updatedAt > ceiling ? { ...raw, updatedAt: ceiling } : raw
      const row = existing.get(userId, c.kind, c.id) as { updated_at: number } | undefined
      // LWW: stale writes are ignored. Ties keep the existing record (idempotent re-push).
      if (row && row.updated_at >= c.updatedAt) continue
      const { seq } = bump.get(userId) as { seq: number }
      upsert.run(userId, c.kind, c.id, JSON.stringify(c.data), c.updatedAt, c.deleted ? 1 : 0, seq)
    }

    const rows = db
      .prepare(
        'SELECT kind, id, data, updated_at, deleted, seq FROM records WHERE user_id=? AND seq>? ORDER BY seq LIMIT ?',
      )
      .all(userId, cursor, PULL_LIMIT + 1) as {
      kind: string; id: string; data: string; updated_at: number; deleted: number; seq: number
    }[]
    db.exec('COMMIT')

    const hasMore = rows.length > PULL_LIMIT
    const page = rows.slice(0, PULL_LIMIT)
    return {
      cursor: page.length ? page[page.length - 1].seq : cursor,
      hasMore,
      changes: page.map((r) => ({
        kind: r.kind, id: r.id, data: JSON.parse(r.data), updatedAt: r.updated_at, deleted: !!r.deleted,
      })),
    }
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}
