import pg from 'pg'
import { type Change, type PushSub, MAX_CLOCK_SKEW_MS, PULL_LIMIT, type Repo, type ResyncRequired, type SyncResult, dedupe } from './repo.js'

// Postgres differences that matter:
//  * Many requests run concurrently, so correctness comes from the per-user row lock (SELECT ... FOR UPDATE):
//    two syncs for the same user serialise, which keeps seq order == commit order.
//  * data is JSONB; the LWW rule lives in the upsert's WHERE clause, so stale writes cost no extra round trip.
//  * One multi-row upsert per request instead of one statement per change.
export function postgresRepo(connectionString: string, opts: { max?: number } = {}): Repo {
  const pool = new pg.Pool({ connectionString, max: opts.max ?? 10 })
  let ready: Promise<void> | null = null
  const init = () => (ready ??= (async () => {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
        seq BIGINT NOT NULL DEFAULT 0, purged_through BIGINT NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS records (
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, id TEXT NOT NULL,
        data JSONB NOT NULL, updated_at BIGINT NOT NULL, deleted BOOLEAN NOT NULL DEFAULT FALSE,
        seq BIGINT NOT NULL, server_ts BIGINT NOT NULL DEFAULT 0,
        PRIMARY KEY (user_id, kind, id)
      );
      CREATE INDEX IF NOT EXISTS records_pull ON records(user_id, seq);
      CREATE INDEX IF NOT EXISTS records_tomb ON records(server_ts) WHERE deleted;
      CREATE TABLE IF NOT EXISTS refresh_tokens (
        token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, family_id TEXT NOT NULL,
        expires_at BIGINT NOT NULL, used_at BIGINT
      );
      CREATE INDEX IF NOT EXISTS refresh_family ON refresh_tokens(family_id);
      CREATE TABLE IF NOT EXISTS push_subs (
        endpoint TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, p256dh TEXT NOT NULL, auth TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS push_subs_user ON push_subs(user_id);
      CREATE TABLE IF NOT EXISTS push_jobs (
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, key TEXT NOT NULL, fire_at BIGINT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL,
        PRIMARY KEY (user_id, key)
      );
      CREATE INDEX IF NOT EXISTS push_jobs_due ON push_jobs(fire_at);`)
  })())
  const q = async <T extends pg.QueryResultRow = any>(text: string, params?: unknown[]) => { await init(); return pool.query<T>(text, params) }
  const num = (v: unknown) => Number(v) // BIGINT comes back as string; our values fit safely in a double

  return {
    async createUser(id, email, hash) {
      const r = await q('INSERT INTO users (id,email,password_hash) VALUES ($1,$2,$3) ON CONFLICT (email) DO NOTHING', [id, email, hash])
      return r.rowCount === 1
    },
    async findUserByEmail(email) {
      const r = await q('SELECT id, password_hash FROM users WHERE email=$1', [email])
      return r.rows[0] ? { id: r.rows[0].id, passwordHash: r.rows[0].password_hash } : null
    },

    async sync(userId, cursor, changes): Promise<SyncResult | ResyncRequired> {
      await init()
      const now = Date.now()
      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        const u = await client.query('SELECT seq, purged_through FROM users WHERE id=$1 FOR UPDATE', [userId])
        if (!u.rows[0]) { await client.query('ROLLBACK'); throw new Error('unknown user') }
        if (cursor > 0 && cursor < num(u.rows[0].purged_through)) { await client.query('ROLLBACK'); return { resync: true } }

        const batch = dedupe(changes, now + MAX_CLOCK_SKEW_MS)
        if (batch.length) {
          // Unique, increasing seq per row (NOT one shared value): pulls page by `seq > cursor LIMIT n`, and rows
          // sharing a seq could be split across pages and skipped. Seqs of rows rejected by LWW are simply unused.
          const base = num(u.rows[0].seq)
          const values: unknown[] = [userId, now]
          const tuples = batch.map((c, i) => {
            values.push(c.kind, c.id, JSON.stringify(c.data), c.updatedAt, c.deleted, base + 1 + i)
            const o = values.length - 5
            return `($1,$${o},$${o + 1},$${o + 2}::jsonb,$${o + 3},$${o + 4},$${o + 5},$2)`
          })
          await client.query(
            `INSERT INTO records (user_id,kind,id,data,updated_at,deleted,seq,server_ts) VALUES ${tuples.join(',')}
             ON CONFLICT (user_id,kind,id) DO UPDATE SET data=EXCLUDED.data, updated_at=EXCLUDED.updated_at,
               deleted=EXCLUDED.deleted, seq=EXCLUDED.seq, server_ts=EXCLUDED.server_ts
             WHERE records.updated_at < EXCLUDED.updated_at`, values)
          await client.query('UPDATE users SET seq=$2 WHERE id=$1', [userId, base + batch.length])
        }
        const rows = await client.query(
          'SELECT kind,id,data,updated_at,deleted,seq FROM records WHERE user_id=$1 AND seq>$2 ORDER BY seq LIMIT $3', [userId, cursor, PULL_LIMIT + 1])
        await client.query('COMMIT')
        const page = rows.rows.slice(0, PULL_LIMIT)
        return {
          cursor: page.length ? num(page[page.length - 1].seq) : cursor,
          hasMore: rows.rows.length > PULL_LIMIT,
          changes: page.map((r) => ({ kind: r.kind as Change['kind'], id: r.id, data: r.data, updatedAt: num(r.updated_at), deleted: r.deleted })),
        }
      } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e } finally { client.release() }
    },

    async purgeTombstones(olderThanMs) {
      const cutoff = Date.now() - olderThanMs
      await init()
      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        await client.query(`UPDATE users u SET purged_through = GREATEST(u.purged_through, COALESCE(
            (SELECT MAX(r.seq) FROM records r WHERE r.user_id=u.id AND r.deleted AND r.server_ts < $1), 0))`, [cutoff])
        const res = await client.query('DELETE FROM records WHERE deleted AND server_ts < $1', [cutoff])
        await client.query('COMMIT')
        return res.rowCount ?? 0
      } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e } finally { client.release() }
    },

    async saveRefresh(r) { await q('INSERT INTO refresh_tokens (token_hash,user_id,family_id,expires_at) VALUES ($1,$2,$3,$4)', [r.tokenHash, r.userId, r.familyId, r.expiresAt]) },
    async findRefresh(h) {
      const r = (await q('SELECT token_hash,user_id,family_id,expires_at,used_at FROM refresh_tokens WHERE token_hash=$1', [h])).rows[0]
      return r ? { tokenHash: r.token_hash, userId: r.user_id, familyId: r.family_id, expiresAt: num(r.expires_at), usedAt: r.used_at == null ? null : num(r.used_at) } : null
    },
    async markRefreshUsed(h, now) { return (await q('UPDATE refresh_tokens SET used_at=$2 WHERE token_hash=$1 AND used_at IS NULL', [h, now])).rowCount === 1 },
    async revokeFamily(f) { await q('DELETE FROM refresh_tokens WHERE family_id=$1', [f]) },
    async revokeUser(u) { await q('DELETE FROM refresh_tokens WHERE user_id=$1', [u]) },
    async purgeExpiredRefresh(now) { return (await q('DELETE FROM refresh_tokens WHERE expires_at < $1', [now])).rowCount ?? 0 },

    async savePushSub(userId, sub) {
      await q(`INSERT INTO push_subs (endpoint,user_id,p256dh,auth) VALUES ($1,$2,$3,$4)
        ON CONFLICT (endpoint) DO UPDATE SET user_id=EXCLUDED.user_id, p256dh=EXCLUDED.p256dh, auth=EXCLUDED.auth`, [sub.endpoint, userId, sub.p256dh, sub.auth])
    },
    async deletePushSub(endpoint) { await q('DELETE FROM push_subs WHERE endpoint=$1', [endpoint]) },
    async listPushSubs(userId) { return (await q('SELECT endpoint,p256dh,auth FROM push_subs WHERE user_id=$1', [userId])).rows as PushSub[] },
    async schedulePush(userId, key, fireAt, title, body) {
      await q(`INSERT INTO push_jobs (user_id,key,fire_at,title,body) VALUES ($1,$2,$3,$4,$5)
        ON CONFLICT (user_id,key) DO UPDATE SET fire_at=EXCLUDED.fire_at, title=EXCLUDED.title, body=EXCLUDED.body`, [userId, key, fireAt, title, body])
    },
    async cancelPush(userId, key) { await q('DELETE FROM push_jobs WHERE user_id=$1 AND key=$2', [userId, key]) },
    // SKIP LOCKED: several app instances can run the scheduler at once and each job is claimed by exactly one.
    async claimDuePush(now, limit) {
      const r = await q(`DELETE FROM push_jobs WHERE (user_id,key) IN (
          SELECT user_id,key FROM push_jobs WHERE fire_at <= $1 ORDER BY fire_at LIMIT $2 FOR UPDATE SKIP LOCKED) RETURNING user_id,title,body`, [now, limit])
      return r.rows.map((x) => ({ userId: x.user_id, title: x.title, body: x.body }))
    },

    async ping() { await q('SELECT 1') },
    async close() { await pool.end() },
    async reset() { await q('TRUNCATE push_jobs, push_subs, refresh_tokens, records, users CASCADE') },
  }
}
