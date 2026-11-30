import { beforeEach, describe, expect, it } from 'vitest'
import { buildApp } from './app.js'
import { openDb } from './db.js'

async function setup() {
  const app = await buildApp(openDb(':memory:'), { jwtSecret: 'test' })
  const reg = async (email: string) => {
    const r = await app.inject({ method: 'POST', url: '/auth/register', payload: { email, password: 'password123' } })
    return { authorization: `Bearer ${r.json().token}` }
  }
  const push = async (h: Record<string, string>, cursor: number, changes: object[] = []) =>
    (await app.inject({ method: 'POST', url: '/sync', headers: h, payload: { cursor, changes } })).json()
  return { app, reg, push }
}
const task = (id: string, updatedAt: number, title = 't', deleted = false) =>
  ({ kind: 'task', id, data: { title }, updatedAt, deleted })

describe('sync', () => {
  let s: Awaited<ReturnType<typeof setup>>
  beforeEach(async () => { s = await setup() })

  it('rejects unauthenticated requests', async () => {
    const r = await s.app.inject({ method: 'POST', url: '/sync', payload: { cursor: 0, changes: [] } })
    expect(r.statusCode).toBe(401)
  })

  it('device B pulls what device A pushed', async () => {
    const h = await s.reg('a@x.com')
    await s.push(h, 0, [task('1', 100, 'hello')])
    const pulled = await s.push(h, 0)
    expect(pulled.changes).toHaveLength(1)
    expect(pulled.changes[0].data.title).toBe('hello')
  })

  it('last write wins; stale writes are ignored', async () => {
    const h = await s.reg('a@x.com')
    await s.push(h, 0, [task('1', 200, 'new')])
    await s.push(h, 0, [task('1', 100, 'old')]) // stale
    const r = await s.push(h, 0)
    expect(r.changes[0].data.title).toBe('new')
  })

  it('cursor returns only newer changes; re-push is idempotent', async () => {
    const h = await s.reg('a@x.com')
    const a = await s.push(h, 0, [task('1', 100)])
    const again = await s.push(h, a.cursor, [task('1', 100)])
    expect(again.changes).toHaveLength(0)
    const b = await s.push(h, a.cursor, [task('2', 101)])
    expect(b.changes.map((c: any) => c.id)).toEqual(['2'])
  })

  it('propagates deletes as tombstones', async () => {
    const h = await s.reg('a@x.com')
    const a = await s.push(h, 0, [task('1', 100)])
    const b = await s.push(h, a.cursor, [task('1', 200, 't', true)])
    expect(b.changes[0].deleted).toBe(true)
  })

  it('isolates users', async () => {
    const a = await s.reg('a@x.com'), b = await s.reg('b@x.com')
    await s.push(a, 0, [task('1', 100)])
    expect((await s.push(b, 0)).changes).toHaveLength(0)
  })

  it('validates input and paginates', async () => {
    const h = await s.reg('a@x.com')
    const bad = await s.app.inject({ method: 'POST', url: '/sync', headers: h, payload: { cursor: 0, changes: [{ kind: 'nope' }] } })
    expect(bad.statusCode).toBe(400)
    for (let i = 0; i < 2; i++) await s.push(h, 0, Array.from({ length: 300 }, (_, j) => task(`${i}-${j}`, 1)))
    const p1 = await s.push(h, 0)
    expect(p1.hasMore).toBe(true)
    const p2 = await s.push(h, p1.cursor)
    expect(p1.changes.length + p2.changes.length).toBe(600)
  })

  it('clamps timestamps from a clock that is far in the future', async () => {
    const h = await s.reg('a@x.com')
    const year = Date.now() + 365 * 86_400_000
    await s.push(h, 0, [task('1', year, 'skewed')])
    const r = await s.push(h, 0)
    expect(r.changes[0].updatedAt).toBeLessThanOrEqual(Date.now() + 5 * 60_000)
  })

  it('accepts the new goal kind', async () => {
    const h = await s.reg('a@x.com')
    await s.push(h, 0, [{ kind: 'goal', id: 'daily', data: { metric: 'minutes', target: 120 }, updatedAt: 1, deleted: false }])
    expect((await s.push(h, 0)).changes[0].kind).toBe('goal')
  })
})
