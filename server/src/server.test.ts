import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { buildApp, type AppOptions } from './app.js'
import { postgresRepo } from './postgres.js'
import type { Repo } from './repo.js'
import { sqliteRepo } from './sqlite.js'

// The same suite runs against every storage backend. Postgres joins when TEST_DATABASE_URL is set.
const backends: [string, () => Repo][] = [['sqlite', () => sqliteRepo(':memory:')]]
if (process.env.TEST_DATABASE_URL) backends.push(['postgres', () => postgresRepo(process.env.TEST_DATABASE_URL!)])

const task = (id: string, updatedAt: number, title = 't', deleted = false) =>
  ({ kind: 'task', id, data: { title }, updatedAt, deleted })

describe.each(backends)('server on %s', (_name, make) => {
  const repo = make()
  afterAll(() => repo.close())
  beforeEach(() => repo.reset())

  async function setup(opts: Partial<AppOptions> = {}) {
    const app = await buildApp(repo, { jwtSecret: 'test-secret-at-least-32-characters-long', ...opts })
    const reg = async (email: string) => {
      const r = await app.inject({ method: 'POST', url: '/auth/register', payload: { email, password: 'password123' } })
      return { headers: { authorization: `Bearer ${r.json().token}` } as Record<string, string>, cookie: r.cookies.find((c) => c.name === 'rt')!, res: r }
    }
    const push = async (h: { headers: Record<string, string> }, cursor: number, changes: object[] = []) =>
      (await app.inject({ method: 'POST', url: '/sync', headers: h.headers, payload: { cursor, changes } })).json()
    const refresh = (cookie: string, headers: Record<string, string> = {}) =>
      app.inject({ method: 'POST', url: '/auth/refresh', cookies: { rt: cookie }, headers })
    return { app, reg, push, refresh }
  }

  describe('sync', () => {
    it('rejects unauthenticated requests', async () => {
      const { app } = await setup()
      expect((await app.inject({ method: 'POST', url: '/sync', payload: { cursor: 0, changes: [] } })).statusCode).toBe(401)
    })

    it('device B pulls what device A pushed', async () => {
      const { reg, push } = await setup(); const h = await reg('a@x.com')
      await push(h, 0, [task('1', 100, 'hello')])
      const pulled = await push(h, 0)
      expect(pulled.changes).toHaveLength(1)
      expect(pulled.changes[0].data.title).toBe('hello')
    })

    it('last write wins; stale writes are ignored', async () => {
      const { reg, push } = await setup(); const h = await reg('a@x.com')
      await push(h, 0, [task('1', 200, 'new')])
      await push(h, 0, [task('1', 100, 'old')])
      expect((await push(h, 0)).changes[0].data.title).toBe('new')
    })

    it('within one request the newest write to a record wins regardless of order', async () => {
      const { reg, push } = await setup(); const h = await reg('a@x.com')
      await push(h, 0, [task('1', 300, 'newest'), task('1', 100, 'oldest'), task('1', 200, 'middle')])
      const r = await push(h, 0)
      expect(r.changes).toHaveLength(1)
      expect(r.changes[0].data.title).toBe('newest')
    })

    it('cursor returns only newer changes; re-push is idempotent', async () => {
      const { reg, push } = await setup(); const h = await reg('a@x.com')
      const a = await push(h, 0, [task('1', 100)])
      expect((await push(h, a.cursor, [task('1', 100)])).changes).toHaveLength(0)
      expect((await push(h, a.cursor, [task('2', 101)])).changes.map((c: any) => c.id)).toEqual(['2'])
    })

    it('propagates deletes as tombstones and isolates users', async () => {
      const { reg, push } = await setup(); const a = await reg('a@x.com'), b = await reg('b@x.com')
      const r = await push(a, 0, [task('1', 100)])
      expect((await push(a, r.cursor, [task('1', 200, 't', true)])).changes[0].deleted).toBe(true)
      expect((await push(b, 0)).changes).toHaveLength(0)
    })

    it('clamps timestamps from a clock in the far future', async () => {
      const { reg, push } = await setup(); const h = await reg('a@x.com')
      await push(h, 0, [task('1', Date.now() + 365 * 86_400_000, 'skewed')])
      expect((await push(h, 0)).changes[0].updatedAt).toBeLessThanOrEqual(Date.now() + 5 * 60_000)
    })

    it('validates input and paginates without skipping rows', async () => {
      const { app, reg, push } = await setup(); const h = await reg('a@x.com')
      expect((await app.inject({ method: 'POST', url: '/sync', headers: h.headers, payload: { cursor: 0, changes: [{ kind: 'nope' }] } })).statusCode).toBe(400)
      for (let i = 0; i < 2; i++) await push(h, 0, Array.from({ length: 300 }, (_, j) => task(`${i}-${j}`, 1)))
      const p1 = await push(h, 0); expect(p1.hasMore).toBe(true)
      const p2 = await push(h, p1.cursor)
      const ids = new Set([...p1.changes, ...p2.changes].map((c: any) => c.id))
      expect(ids.size).toBe(600) // every record seen exactly once across pages
    })

    it('accepts purchase records (kind unlock)', async () => {
      const { reg, push } = await setup(); const h = await reg('a@x.com')
      await push(h, 0, [{ kind: 'unlock', id: 'sound-chime', data: { cost: 100 }, updatedAt: 5, deleted: false }])
      const r = await push(h, 0)
      expect(r.changes).toEqual([{ kind: 'unlock', id: 'sound-chime', data: { cost: 100 }, updatedAt: 5, deleted: false }])
    })

    it('accepts timer and prefs singleton records', async () => {
      const { reg, push } = await setup(); const h = await reg('a@x.com')
      await push(h, 0, [{ kind: 'timer', id: 'current', data: { status: 'running' }, updatedAt: 5, deleted: false }, { kind: 'prefs', id: 'main', data: { focusMin: 50 }, updatedAt: 5, deleted: false }])
      expect((await push(h, 0)).changes.map((c: any) => c.kind).sort()).toEqual(['prefs', 'timer'])
    })
  })

  describe('concurrency', () => {
    it('parallel syncs for one user lose nothing, even when the data spans several pages', async () => {
      const { reg, push } = await setup(); const h = await reg('a@x.com')
      // 1500 rows from 30 concurrent requests > 3 pages of 500. If two requests were ever handed the same
      // sequence numbers, a page boundary would land inside a run of equal seqs and silently skip rows.
      await Promise.all(Array.from({ length: 30 }, (_, i) => push(h, 0, Array.from({ length: 50 }, (_, j) => task(`${i}-${j}`, 1)))))
      const all: any[] = []; let cursor = 0, more = true, pages = 0
      while (more) { const r = await push(h, cursor); all.push(...r.changes); cursor = r.cursor; more = r.hasMore; pages++ }
      expect(pages).toBeGreaterThanOrEqual(3)
      expect(new Set(all.map((c) => c.id)).size).toBe(1500)
    })

    it('racing writes to one record resolve to the newest timestamp', async () => {
      const { reg, push } = await setup(); const h = await reg('a@x.com')
      await Promise.all(Array.from({ length: 30 }, (_, i) => push(h, 0, [task('hot', 1000 + i, `v${i}`)])))
      expect((await push(h, 0)).changes[0].data.title).toBe('v29')
    })

    it('a puller never skips a record committed while it is paging (cursor monotonicity)', async () => {
      const { reg, push } = await setup(); const h = await reg('a@x.com')
      await push(h, 0, Array.from({ length: 10 }, (_, j) => task(`a${j}`, 1)))
      const first = await push(h, 0)
      await push(h, 0, [task('late', 1)]) // lands after the puller's cursor
      const second = await push(h, first.cursor)
      expect(second.changes.map((c: any) => c.id)).toEqual(['late'])
    })
  })

  describe('auth', () => {
    it('register sets an httpOnly SameSite=Strict refresh cookie scoped to /auth and returns a short-lived access token', async () => {
      const { reg } = await setup(); const { cookie, res } = await reg('a@x.com')
      expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Strict', path: '/auth' })
      const payload = JSON.parse(Buffer.from(res.json().token.split('.')[1], 'base64url').toString())
      expect(payload.exp - payload.iat).toBeLessThanOrEqual(15 * 60)
    })

    it('rejects duplicate emails, bad passwords and does not reveal which accounts exist', async () => {
      const { app, reg } = await setup(); await reg('a@x.com')
      expect((await app.inject({ method: 'POST', url: '/auth/register', payload: { email: 'A@x.com', password: 'password123' } })).statusCode).toBe(409) // case-insensitive
      const wrongPw = await app.inject({ method: 'POST', url: '/auth/login', payload: { email: 'a@x.com', password: 'nope-nope-nope' } })
      const noUser = await app.inject({ method: 'POST', url: '/auth/login', payload: { email: 'who@x.com', password: 'nope-nope-nope' } })
      expect([wrongPw.statusCode, noUser.statusCode]).toEqual([401, 401])
      expect(wrongPw.body).toBe(noUser.body)
    })

    it('refresh rotates the token and returns a working access token', async () => {
      const { reg, refresh, push } = await setup(); const { cookie } = await reg('a@x.com')
      const r = await refresh(cookie.value)
      expect(r.statusCode).toBe(200)
      const next = r.cookies.find((c) => c.name === 'rt')!
      expect(next.value).not.toBe(cookie.value)
      expect((await push({ headers: { authorization: `Bearer ${r.json().token}` } }, 0)).cursor).toBe(0)
    })

    it('reusing a spent refresh token after the grace window revokes the whole session', async () => {
      const { reg, refresh } = await setup({ refreshGraceMs: 0 }); const { cookie } = await reg('a@x.com')
      const r = await refresh(cookie.value); const fresh = r.cookies.find((c) => c.name === 'rt')!.value
      await new Promise((res) => setTimeout(res, 5))
      expect((await refresh(cookie.value)).statusCode).toBe(401) // stolen/replayed old token
      expect((await refresh(fresh)).statusCode).toBe(401) // ...and the legitimate newer one is revoked too
    })

    it('two tabs refreshing at the same moment do not log the user out', async () => {
      const { reg, refresh } = await setup(); const { cookie } = await reg('a@x.com') // default 10s grace
      const [a, b] = await Promise.all([refresh(cookie.value), refresh(cookie.value)])
      expect([a.statusCode, b.statusCode].sort()).toEqual([200, 401]) // exactly one wins
      const winner = (a.statusCode === 200 ? a : b).cookies.find((c) => c.name === 'rt')!.value
      expect((await refresh(winner)).statusCode).toBe(200) // the family survived
    })

    it('logout revokes the session; expired and missing tokens are refused; foreign origins are blocked', async () => {
      const { app, reg, refresh } = await setup(); const { cookie } = await reg('a@x.com')
      expect((await refresh(cookie.value, { origin: 'https://evil.example' })).statusCode).toBe(403)
      expect((await app.inject({ method: 'POST', url: '/auth/refresh' })).statusCode).toBe(401)
      await app.inject({ method: 'POST', url: '/auth/logout', cookies: { rt: cookie.value } })
      expect((await refresh(cookie.value)).statusCode).toBe(401)

      const exp = await setup({ refreshTtlDays: -1 }); const c2 = await exp.reg('b@x.com')
      expect((await exp.refresh(c2.cookie.value)).statusCode).toBe(401)
    })

    it('stores only a hash of the refresh token', async () => {
      const { reg } = await setup(); const { cookie } = await reg('a@x.com')
      expect(await repo.findRefresh(cookie.value)).toBeNull() // the raw value is not a lookup key
    })
  })

  describe('tombstone purge', () => {
    it('removes old tombstones but never live records, and makes stale clients resync', async () => {
      const { app, reg, push } = await setup(); const h = await reg('a@x.com')
      await push(h, 0, [task('keep', 1, 'alive'), task('gone', 1, 'x')])
      const first = await push(h, 0)
      await push(h, first.cursor, [task('gone', 2, 'x', true)]) // tombstone
      const removed = await repo.purgeTombstones(-1000) // pretend every tombstone is old
      expect(removed).toBe(1)

      const full = await push(h, 0) // cursor 0 = fresh device: allowed, gets live data only
      expect(full.changes.map((c: any) => c.id)).toEqual(['keep'])
      const stale = await app.inject({ method: 'POST', url: '/sync', headers: h.headers, payload: { cursor: first.cursor, changes: [] } })
      expect(stale.statusCode).toBe(409)
      expect(stale.json().error).toBe('resync_required')
    })

    it('a client that is already past the purge point is unaffected', async () => {
      const { reg, push } = await setup(); const h = await reg('a@x.com')
      await push(h, 0, [task('1', 1, 'x', true)])
      await repo.purgeTombstones(-1000)
      const r = await push(h, 0, [task('2', 5)])
      expect((await push(h, r.cursor, [])).changes).toHaveLength(0) // no 409
    })
  })

  describe('platform', () => {
    it('health reports DB status and responses carry security headers', async () => {
      const { app } = await setup()
      const r = await app.inject({ method: 'GET', url: '/health' })
      expect(r.json()).toEqual({ ok: true })
      expect(r.headers['x-content-type-options']).toBe('nosniff')
      expect(r.headers['content-security-policy']).toContain("default-src 'self'")
    })

    it('serves the PWA with correct caching and an SPA fallback, without shadowing the API', async () => {
      const dir = mkdtempSync(join(tmpdir(), 'pwa-'))
      writeFileSync(join(dir, 'index.html'), '<!doctype html><title>app</title>')
      const { app } = await setup({ staticDir: dir })
      const idx = await app.inject({ method: 'GET', url: '/' })
      expect(idx.body).toContain('<title>app</title>'); expect(idx.headers['cache-control']).toBe('no-cache')
      expect((await app.inject({ method: 'GET', url: '/some/client/route' })).body).toContain('<title>app</title>')
      expect((await app.inject({ method: 'GET', url: '/sync' })).json()).toEqual({ error: 'not_found' })
    })
  })
})
