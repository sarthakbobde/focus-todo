import { DatabaseSync } from 'node:sqlite'
import { type Change, type PushSub, MAX_CLOCK_SKEW_MS, PULL_LIMIT, type RefreshRecord, type Repo, type ResyncRequired, type SyncResult, dedupe } from './repo.js'

// node:sqlite is synchronous, so each method below runs to completion without yielding: BEGIN IMMEDIATE
// ... COMMIT can never interleave with another request. Fine for dev, tests and small single-node deploys.
export function sqliteRepo(path = ':memory:'): Repo {
  const db = new DatabaseSync(path)
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
      seq INTEGER NOT NULL DEFAULT 0, purged_through INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS records (
      user_id TEXT NOT NULL REFERENCES users(id), kind TEXT NOT NULL, id TEXT NOT NULL,
      data TEXT NOT NULL, updated_at INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0,
      seq INTEGER NOT NULL, server_ts INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (user_id, kind, id)
    );
    CREATE INDEX IF NOT EXISTS records_pull ON records(user_id, seq);
    CREATE INDEX IF NOT EXISTS records_tomb ON records(deleted, server_ts);
    CREATE TABLE IF NOT EXISTS refresh_tokens (
      token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), family_id TEXT NOT NULL,
      expires_at INTEGER NOT NULL, used_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS refresh_family ON refresh_tokens(family_id);
    CREATE TABLE IF NOT EXISTS push_subs (
      endpoint TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), p256dh TEXT NOT NULL, auth TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS push_subs_user ON push_subs(user_id);
    CREATE TABLE IF NOT EXISTS push_jobs (
      user_id TEXT NOT NULL REFERENCES users(id), key TEXT NOT NULL, fire_at INTEGER NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL,
      PRIMARY KEY (user_id, key)
    );
    CREATE INDEX IF NOT EXISTS push_jobs_due ON push_jobs(fire_at);
  `)

  return {
    async createUser(id, email, hash) {
      try { db.prepare('INSERT INTO users (id,email,password_hash) VALUES (?,?,?)').run(id, email, hash); return true } catch { return false }
    },
    async findUserByEmail(email) {
      const u = db.prepare('SELECT id, password_hash FROM users WHERE email=?').get(email) as { id: string; password_hash: string } | undefined
      return u ? { id: u.id, passwordHash: u.password_hash } : null
    },

    async sync(userId, cursor, changes): Promise<SyncResult | ResyncRequired> {
      const now = Date.now()
      db.exec('BEGIN IMMEDIATE')
      try {
        const user = db.prepare('SELECT purged_through FROM users WHERE id=?').get(userId) as { purged_through: number } | undefined
        if (user && cursor > 0 && cursor < user.purged_through) { db.exec('ROLLBACK'); return { resync: true } }

        const bump = db.prepare('UPDATE users SET seq = seq + 1 WHERE id = ? RETURNING seq')
        const existing = db.prepare('SELECT updated_at FROM records WHERE user_id=? AND kind=? AND id=?')
        const upsert = db.prepare(`
          INSERT INTO records (user_id, kind, id, data, updated_at, deleted, seq, server_ts) VALUES (?,?,?,?,?,?,?,?)
          ON CONFLICT (user_id, kind, id) DO UPDATE SET
            data = excluded.data, updated_at = excluded.updated_at, deleted = excluded.deleted,
            seq = excluded.seq, server_ts = excluded.server_ts`)
        for (const c of dedupe(changes, now + MAX_CLOCK_SKEW_MS)) {
          const row = existing.get(userId, c.kind, c.id) as { updated_at: number } | undefined
          if (row && row.updated_at >= c.updatedAt) continue // LWW: stale or duplicate write
          const { seq } = bump.get(userId) as { seq: number }
          upsert.run(userId, c.kind, c.id, JSON.stringify(c.data), c.updatedAt, c.deleted ? 1 : 0, seq, now)
        }
        const rows = db.prepare('SELECT kind,id,data,updated_at,deleted,seq FROM records WHERE user_id=? AND seq>? ORDER BY seq LIMIT ?')
          .all(userId, cursor, PULL_LIMIT + 1) as { kind: string; id: string; data: string; updated_at: number; deleted: number; seq: number }[]
        db.exec('COMMIT')
        const page = rows.slice(0, PULL_LIMIT)
        return {
          cursor: page.length ? page[page.length - 1].seq : cursor,
          hasMore: rows.length > PULL_LIMIT,
          changes: page.map((r) => ({ kind: r.kind as Change['kind'], id: r.id, data: JSON.parse(r.data), updatedAt: r.updated_at, deleted: !!r.deleted })),
        }
      } catch (e) { db.exec('ROLLBACK'); throw e }
    },

    async purgeTombstones(olderThanMs) {
      const cutoff = Date.now() - olderThanMs
      db.exec('BEGIN IMMEDIATE')
      try {
        // Remember how far we purged per user: clients behind this point may have missed deletions.
        db.prepare(`UPDATE users SET purged_through = MAX(purged_through, COALESCE(
            (SELECT MAX(seq) FROM records r WHERE r.user_id = users.id AND r.deleted=1 AND r.server_ts < ?), 0))`).run(cutoff)
        const res = db.prepare('DELETE FROM records WHERE deleted=1 AND server_ts < ?').run(cutoff)
        db.exec('COMMIT')
        return Number(res.changes)
      } catch (e) { db.exec('ROLLBACK'); throw e }
    },

    async saveRefresh(r) {
      db.prepare('INSERT INTO refresh_tokens (token_hash,user_id,family_id,expires_at) VALUES (?,?,?,?)').run(r.tokenHash, r.userId, r.familyId, r.expiresAt)
    },
    async findRefresh(h) {
      const r = db.prepare('SELECT token_hash,user_id,family_id,expires_at,used_at FROM refresh_tokens WHERE token_hash=?').get(h) as
        { token_hash: string; user_id: string; family_id: string; expires_at: number; used_at: number | null } | undefined
      return r ? { tokenHash: r.token_hash, userId: r.user_id, familyId: r.family_id, expiresAt: r.expires_at, usedAt: r.used_at } : null
    },
    async markRefreshUsed(h, now) { return Number(db.prepare('UPDATE refresh_tokens SET used_at=? WHERE token_hash=? AND used_at IS NULL').run(now, h).changes) === 1 },
    async revokeFamily(f) { db.prepare('DELETE FROM refresh_tokens WHERE family_id=?').run(f) },
    async revokeUser(u) { db.prepare('DELETE FROM refresh_tokens WHERE user_id=?').run(u) },
    async purgeExpiredRefresh(now) { return Number(db.prepare('DELETE FROM refresh_tokens WHERE expires_at < ?').run(now).changes) },

    async savePushSub(userId, sub) {
      db.prepare(`INSERT INTO push_subs (endpoint,user_id,p256dh,auth) VALUES (?,?,?,?)
        ON CONFLICT (endpoint) DO UPDATE SET user_id=excluded.user_id, p256dh=excluded.p256dh, auth=excluded.auth`).run(sub.endpoint, userId, sub.p256dh, sub.auth)
    },
    async deletePushSub(endpoint) { db.prepare('DELETE FROM push_subs WHERE endpoint=?').run(endpoint) },
    async listPushSubs(userId) {
      return (db.prepare('SELECT endpoint,p256dh,auth FROM push_subs WHERE user_id=?').all(userId) as unknown as PushSub[]).map((r) => ({ endpoint: r.endpoint, p256dh: r.p256dh, auth: r.auth }))
    },
    async schedulePush(userId, key, fireAt, title, body) {
      db.prepare(`INSERT INTO push_jobs (user_id,key,fire_at,title,body) VALUES (?,?,?,?,?)
        ON CONFLICT (user_id,key) DO UPDATE SET fire_at=excluded.fire_at, title=excluded.title, body=excluded.body`).run(userId, key, fireAt, title, body)
    },
    async cancelPush(userId, key) { db.prepare('DELETE FROM push_jobs WHERE user_id=? AND key=?').run(userId, key) },
    async claimDuePush(now, limit) {
      const rows = db.prepare(`DELETE FROM push_jobs WHERE rowid IN (SELECT rowid FROM push_jobs WHERE fire_at <= ? ORDER BY fire_at LIMIT ?)
        RETURNING user_id, title, body`).all(now, limit) as { user_id: string; title: string; body: string }[]
      return rows.map((r) => ({ userId: r.user_id, title: r.title, body: r.body }))
    },

    async ping() { db.prepare('SELECT 1').get() },
    async close() { db.close() },
    async reset() { db.exec('DELETE FROM push_jobs; DELETE FROM push_subs; DELETE FROM refresh_tokens; DELETE FROM records; DELETE FROM users;') },
  }
}
export type { RefreshRecord }
