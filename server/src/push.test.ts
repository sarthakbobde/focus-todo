import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { buildApp } from './app.js'
import { postgresRepo } from './postgres.js'
import { deliverDuePush, endpointAllowed, type PushSender } from './push.js'
import type { Repo } from './repo.js'
import { sqliteRepo } from './sqlite.js'

const backends: [string, () => Repo][] = [['sqlite', () => sqliteRepo(':memory:')]]
if (process.env.TEST_DATABASE_URL) backends.push(['postgres', () => postgresRepo(process.env.TEST_DATABASE_URL!)])

const FCM = 'https://fcm.googleapis.com/fcm/send/abc123'
const keys = { p256dh: 'BPublicKeyBytes', auth: 'authSecret' }

describe('endpoint allowlist (SSRF guard)', () => {
  it('accepts real browser push services', () => {
    for (const u of [FCM, 'https://updates.push.services.mozilla.com/wpush/v2/xyz', 'https://wns2-par02p.notify.windows.com/w/?token=1', 'https://web.push.apple.com/Qabc'])
      expect(endpointAllowed(u), u).toBe(true)
  })
  it('rejects internal addresses, plain http, look-alike hosts and credentials in the URL', () => {
    for (const u of [
      'http://fcm.googleapis.com/x', // not https
      'https://169.254.169.254/latest/meta-data', // cloud metadata
      'https://localhost/x', 'https://127.0.0.1:8080/x', 'https://10.0.0.5/x', 'https://internal.corp/x',
      'https://fcm.googleapis.com.evil.example/x', // suffix trick
      'https://evilfcm.googleapis.com.attacker.io/x', 'https://evil-notify.windows.com.evil.example/x',
      'https://user:pw@fcm.googleapis.com/x', 'not a url', 'file:///etc/passwd',
    ]) expect(endpointAllowed(u), u).toBe(false)
  })
})

describe.each(backends)('web push on %s', (_name, make) => {
  const repo = make()
  afterAll(() => repo.close())
  beforeEach(() => repo.reset())

  const sent: { endpoint: string; title: string; body: string }[] = []
  const okSender: PushSender = async (sub, p) => { sent.push({ endpoint: sub.endpoint, ...p }) }

  async function setup() {
    sent.length = 0
    const app = await buildApp(repo, { jwtSecret: 'test-secret-at-least-32-characters-long', push: { publicKey: 'PUBKEY' } })
    const user = async (email: string) => {
      const r = await app.inject({ method: 'POST', url: '/auth/register', payload: { email, password: 'password123' } })
      return { authorization: `Bearer ${r.json().token}` }
    }
    const call = (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, h: Record<string, string>, payload?: object) => app.inject({ method, url, headers: h, payload })
    return { app, user, call }
  }

  it('requires authentication and exposes the public key', async () => {
    const { app, user, call } = await setup(); const h = await user('a@x.com')
    expect((await app.inject({ method: 'GET', url: '/push/key' })).statusCode).toBe(401)
    expect((await call('GET', '/push/key', h)).json()).toEqual({ publicKey: 'PUBKEY' })
  })

  it('is cleanly disabled when VAPID keys are not configured', async () => {
    const app = await buildApp(repo, { jwtSecret: 'test-secret-at-least-32-characters-long' })
    const r = await app.inject({ method: 'POST', url: '/auth/register', payload: { email: 'a@x.com', password: 'password123' } })
    const res = await app.inject({ method: 'GET', url: '/push/key', headers: { authorization: `Bearer ${r.json().token}` } })
    expect(res.statusCode).toBe(404)
  })

  it('rejects non-push endpoints at subscribe time', async () => {
    const { user, call } = await setup(); const h = await user('a@x.com')
    expect((await call('POST', '/push/subscribe', h, { endpoint: 'https://169.254.169.254/x', keys })).statusCode).toBe(400)
    expect((await call('POST', '/push/subscribe', h, { endpoint: FCM, keys })).statusCode).toBe(204)
  })

  it('delivers a scheduled notification at its time, once, to every device of the user', async () => {
    const { user, call } = await setup(); const h = await user('a@x.com')
    await call('POST', '/push/subscribe', h, { endpoint: FCM, keys })
    await call('POST', '/push/subscribe', h, { endpoint: 'https://updates.push.services.mozilla.com/phone', keys })
    const fireAt = Date.now() + 60_000
    expect((await call('PUT', '/push/schedule', h, { fireAt, title: 'Focus session done!', body: 'Take a break' })).statusCode).toBe(204)

    expect(await deliverDuePush(repo, okSender, fireAt - 1000)).toBe(0) // not yet
    expect(await deliverDuePush(repo, okSender, fireAt + 1000)).toBe(2) // both devices
    expect(sent.map((s) => s.title)).toEqual(['Focus session done!', 'Focus session done!'])
    expect(await deliverDuePush(repo, okSender, fireAt + 2000)).toBe(0) // claimed: never sent twice
  })

  it('pause/reset cancels the job; a new schedule replaces the old one', async () => {
    const { user, call } = await setup(); const h = await user('a@x.com')
    await call('POST', '/push/subscribe', h, { endpoint: FCM, keys })
    const t = Date.now()
    await call('PUT', '/push/schedule', h, { fireAt: t + 10_000, title: 'old' })
    await call('PUT', '/push/schedule', h, { fireAt: t + 20_000, title: 'new' }) // restarted with a different end
    expect(await deliverDuePush(repo, okSender, t + 15_000)).toBe(0) // the old time no longer fires
    await call('DELETE', '/push/schedule', h)
    expect(await deliverDuePush(repo, okSender, t + 30_000)).toBe(0) // cancelled
    expect(sent).toHaveLength(0)
  })

  it('does not notify users who have no subscription, nor other users', async () => {
    const { user, call } = await setup(); const a = await user('a@x.com'), b = await user('b@x.com')
    await call('POST', '/push/subscribe', a, { endpoint: FCM, keys })
    await call('PUT', '/push/schedule', b, { fireAt: Date.now() + 1000, title: 'for b' })
    expect(await deliverDuePush(repo, okSender, Date.now() + 5000)).toBe(0) // b has nowhere to send
    expect(sent).toHaveLength(0)
  })

  it('removes a subscription the browser reports as gone (410) and survives other failures', async () => {
    const { user, call } = await setup(); const h = await user('a@x.com')
    await call('POST', '/push/subscribe', h, { endpoint: FCM, keys })
    const gone: PushSender = async () => { throw Object.assign(new Error('gone'), { statusCode: 410 }) }
    await call('PUT', '/push/schedule', h, { fireAt: Date.now() + 100, title: 't' })
    await deliverDuePush(repo, gone, Date.now() + 1000)
    const userId = (JSON.parse(Buffer.from(h.authorization.split('.')[1], 'base64url').toString()) as { sub: string }).sub
    expect(await repo.listPushSubs(userId)).toHaveLength(0)

    await call('POST', '/push/subscribe', h, { endpoint: FCM, keys })
    const flaky: PushSender = async () => { throw new Error('network blip') }
    await call('PUT', '/push/schedule', h, { fireAt: Date.now() + 100, title: 't' })
    await expect(deliverDuePush(repo, flaky, Date.now() + 1000)).resolves.toBe(0) // no throw
    expect(await repo.listPushSubs(userId)).toHaveLength(1) // transient error keeps the subscription
  })

  it('validates schedules (too far ahead, in the past, oversized text)', async () => {
    const { user, call } = await setup(); const h = await user('a@x.com')
    const bad = (p: object) => call('PUT', '/push/schedule', h, p).then((r) => r.statusCode)
    expect(await bad({ fireAt: Date.now() + 3 * 86_400_000, title: 't' })).toBe(400)
    expect(await bad({ fireAt: Date.now() - 3_600_000, title: 't' })).toBe(400)
    expect(await bad({ fireAt: Date.now() + 1000, title: 'x'.repeat(101) })).toBe(400)
  })

  it('a user can only unsubscribe their own endpoint', async () => {
    const { user, call } = await setup(); const a = await user('a@x.com'), b = await user('b@x.com')
    await call('POST', '/push/subscribe', a, { endpoint: FCM, keys })
    await call('POST', '/push/unsubscribe', b, { endpoint: FCM }) // b tries to remove a's device
    await call('PUT', '/push/schedule', a, { fireAt: Date.now() + 100, title: 't' })
    expect(await deliverDuePush(repo, okSender, Date.now() + 1000)).toBe(1) // still subscribed
  })

  it('two scheduler instances never deliver the same job twice', async () => {
    const { user, call } = await setup(); const h = await user('a@x.com')
    await call('POST', '/push/subscribe', h, { endpoint: FCM, keys })
    await call('PUT', '/push/schedule', h, { fireAt: Date.now() + 100, title: 't' })
    const results = await Promise.all(Array.from({ length: 8 }, () => deliverDuePush(repo, okSender, Date.now() + 1000)))
    expect(results.reduce((a, b) => a + b, 0)).toBe(1)
  })
})
