import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { refreshAccess, useAuth } from './auth'
import { useStore } from './store'
import { syncNow } from './sync'
import type { Kind } from './types'

type Reply = { status: number; body?: unknown } | Error
const json = (r: Reply) => (r instanceof Error ? Promise.reject(r) : Promise.resolve({ ok: r.status < 300, status: r.status, json: async () => r.body ?? {} } as Response))

// A scripted fake server: each call to fetch consumes the next reply, and we record what was asked.
function script(replies: Reply[]) {
  const calls: { url: string; body: any; auth?: string }[] = []
  vi.stubGlobal('fetch', vi.fn((url: string, init: RequestInit = {}) => {
    calls.push({ url: String(url).replace(/^https?:\/\/[^/]+/, ''), body: init.body ? JSON.parse(String(init.body)) : undefined, auth: (init.headers as any)?.authorization })
    const next = replies.shift()
    if (!next) throw new Error('unexpected extra fetch: ' + url)
    return json(next)
  }))
  return calls
}
const ok = (changes: object[] = [], cursor = 0, hasMore = false) => ({ status: 200, body: { cursor, hasMore, changes } })
const s = () => useStore.getState()
const rec = (kind: Kind, id: string, updatedAt = 10) => ({ kind, id, data: { title: id, projectId: 'inbox', estimate: 1, priority: 0, dueDate: null, completed: false, completedAt: null, createdAt: 1, taskId: null, startedAt: 1, durationMs: 1, status: 'completed', name: id }, updatedAt, deleted: false })

beforeEach(() => {
  s().resetData()
  useAuth.setState({ token: 'old', email: 'a@x.com', signedIn: true, status: 'idle', lastSyncedAt: null })
})
afterEach(() => vi.unstubAllGlobals())

describe('access token lifecycle', () => {
  it('refreshes once on 401 and retries the same request with the new token', async () => {
    s().addTask({ title: 'mine', projectId: 'inbox', estimate: 1 })
    const calls = script([{ status: 401 }, { status: 200, body: { token: 'new' } }, ok([], 0)])
    await syncNow()
    expect(calls.map((c) => c.url)).toEqual(['/sync', '/auth/refresh', '/sync'])
    expect(calls[2].auth).toBe('Bearer new')
    expect(calls[2].body.changes).toHaveLength(1) // the push was retried, not dropped
    expect(useAuth.getState().token).toBe('new')
    expect(Object.keys(s().dirty)).toHaveLength(0)
  })

  it('after a page reload (no in-memory token) it first trades the cookie for a token', async () => {
    useAuth.setState({ token: null })
    const calls = script([{ status: 200, body: { token: 'fresh' } }, ok()])
    await syncNow()
    expect(calls.map((c) => c.url)).toEqual(['/auth/refresh', '/sync'])
    expect(calls[1].auth).toBe('Bearer fresh')
  })

  it('a dead session signs out locally but keeps the data', async () => {
    s().addTask({ title: 'keep me', projectId: 'inbox', estimate: 1 })
    script([{ status: 401 }, { status: 401 }])
    await syncNow()
    expect(useAuth.getState().signedIn).toBe(false)
    expect(s().tasks).toHaveLength(1)
    expect(Object.keys(s().dirty)).toHaveLength(1) // still pending: uploaded after the next sign-in
  })

  it('a network failure while refreshing keeps the user signed in', async () => {
    useAuth.setState({ token: null })
    script([new Error('offline')])
    await syncNow()
    expect(useAuth.getState().signedIn).toBe(true)
  })

  it('concurrent refreshes share one request (the server rotates the cookie on every use)', async () => {
    const calls = script([{ status: 200, body: { token: 't2' } }])
    const [a, b] = await Promise.all([refreshAccess(), refreshAccess()])
    expect([a, b]).toEqual(['t2', 't2'])
    expect(calls).toHaveLength(1)
  })

  it('an offline sync keeps work queued for later', async () => {
    s().addTask({ title: 'offline edit', projectId: 'inbox', estimate: 1 })
    script([new Error('network down')])
    await syncNow()
    expect(Object.keys(s().dirty)).toHaveLength(1)
    expect(useAuth.getState().signedIn).toBe(true)
  })
})

describe('full resync after the server purged old tombstones', () => {
  it('re-pulls from cursor 0, drops records the server no longer has, and keeps unsynced local work', async () => {
    // Local state: two clean records that were deleted elsewhere long ago (and purged), one still alive, one unsynced.
    s().applyRemote([rec('task', 'zombie'), rec('task', 'alive'), rec('session', 'old-session')], 7)
    s().addTask({ title: 'unsynced', projectId: 'inbox', estimate: 1 })
    const unsyncedId = s().tasks.find((t) => t.title === 'unsynced')!.id
    expect(s().cursor).toBe(7)

    const calls = script([{ status: 409, body: { error: 'resync_required' } }, ok([rec('task', 'alive')], 3)])
    await syncNow()

    expect(calls[1].body.cursor).toBe(0) // restarted from the beginning
    expect(calls[1].body.changes.map((c: any) => c.id)).toContain(unsyncedId) // our own work was pushed in the retry
    const ids = s().tasks.map((t) => t.id)
    expect(ids).toContain('alive')
    expect(ids).toContain(unsyncedId)
    expect(ids).not.toContain('zombie') // purged on the server: must not linger (or it would be re-pushed as alive)
    expect(s().sessions.map((x) => x.id)).not.toContain('old-session')
    expect(s().projects.map((p) => p.id)).toContain('inbox') // built-in project is never removed
    expect(s().resync).toBe(false)
    expect(s().cursor).toBe(3)
  })

  it('does not delete anything until every page has arrived', async () => {
    s().applyRemote([rec('task', 'on-page-2')], 5)
    script([{ status: 409 }, ok([rec('task', 'on-page-1')], 1, true), ok([rec('task', 'on-page-2')], 2, false)])
    await syncNow()
    expect(s().tasks.map((t) => t.id).sort()).toEqual(['on-page-1', 'on-page-2'])
  })
})
