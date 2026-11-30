import cookie from '@fastify/cookie'
import cors from '@fastify/cors'
import helmet from '@fastify/helmet'
import jwt from '@fastify/jwt'
import rateLimit from '@fastify/rate-limit'
import fastifyStatic from '@fastify/static'
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify'
import { createHash, randomBytes, randomUUID, scrypt as scryptCb, timingSafeEqual } from 'node:crypto'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { z } from 'zod'
import { MAX_SCHEDULE_AHEAD_MS, MAX_SUBS_PER_USER, endpointAllowed, scheduleSchema, subscribeSchema, type PushSender } from './push.js'
import { type Repo, syncRequestSchema } from './repo.js'

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>
const creds = z.object({ email: z.string().email().max(254).toLowerCase(), password: z.string().min(8).max(200) })

// Async scrypt: the sync version blocks the event loop for every login under load.
async function hash(pw: string) {
  const salt = randomBytes(16)
  return `${salt.toString('hex')}:${(await scrypt(pw, salt, 64)).toString('hex')}`
}
async function verify(pw: string, stored: string) {
  const [salt, key] = stored.split(':')
  return timingSafeEqual(await scrypt(pw, Buffer.from(salt, 'hex'), 64), Buffer.from(key, 'hex'))
}
const DUMMY_HASH = `${'00'.repeat(16)}:${'00'.repeat(64)}`
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex')

export interface AppOptions {
  jwtSecret: string
  corsOrigin?: string // exact origin(s), comma separated. Needed only when the PWA is served from another origin.
  logger?: boolean
  staticDir?: string // built PWA to serve (single-origin deployment: no CORS, cookies stay first party)
  secureCookies?: boolean
  trustProxy?: boolean // true when behind a reverse proxy/load balancer, so rate limits see the client IP
  accessTtlSeconds?: number
  refreshTtlDays?: number
  refreshGraceMs?: number
  push?: { publicKey: string; extraHosts?: string[] } // Web Push configured (VAPID public key); delivery is run by the scheduler
  syncRatePerMin?: number // per user; default 240 (4/s is far above a real client, which syncs every 1.5s at most)
}

const COOKIE = 'rt'

export async function buildApp(repo: Repo, o: AppOptions) {
  const accessTtl = o.accessTtlSeconds ?? 15 * 60
  const refreshTtlMs = (o.refreshTtlDays ?? 30) * 86_400_000
  const grace = o.refreshGraceMs ?? 10_000
  const origins = (o.corsOrigin ?? '').split(',').map((x) => x.trim()).filter(Boolean)

  const app = Fastify({
    logger: o.logger ? { redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'] } : false,
    bodyLimit: 1_000_000,
    trustProxy: o.trustProxy ?? false,
  })

  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:'], connectSrc: ["'self'", ...origins], workerSrc: ["'self'", 'blob:'],
        objectSrc: ["'none'"], frameAncestors: ["'none'"],
      },
    },
  })
  await app.register(cors, { origin: origins.length ? origins : false, credentials: true })
  await app.register(cookie)
  await app.register(jwt, { secret: o.jwtSecret })
  await app.register(rateLimit, { global: false })

  const issueRefresh = async (userId: string, reply: FastifyReply, familyId: string = randomUUID()) => {
    const token = randomBytes(32).toString('base64url')
    await repo.saveRefresh({ tokenHash: sha256(token), userId, familyId, expiresAt: Date.now() + refreshTtlMs })
    reply.setCookie(COOKIE, token, {
      httpOnly: true, sameSite: 'strict', secure: o.secureCookies ?? false, path: '/auth', maxAge: Math.floor(refreshTtlMs / 1000),
    })
  }
  const accessFor = (userId: string) => app.jwt.sign({ sub: userId }, { expiresIn: accessTtl })
  const clearCookie = (reply: FastifyReply) => reply.clearCookie(COOKIE, { path: '/auth' })

  // CSRF defence in depth on cookie-authenticated endpoints (SameSite=Strict already blocks cross-site sends):
  // when the browser says where the request came from, it must be us or an allowed origin.
  const originOk = (req: FastifyRequest) => {
    const origin = req.headers.origin
    if (!origin) return true
    return origins.includes(origin) || origin === `${req.protocol}://${req.headers.host}`
  }

  app.get('/health', async (_req, reply) => {
    try { await repo.ping(); return { ok: true } } catch { return reply.code(503).send({ ok: false }) }
  })

  const authLimit = { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }

  app.post('/auth/register', authLimit, async (req, reply) => {
    const body = creds.safeParse(req.body)
    if (!body.success) return reply.code(400).send({ error: 'invalid_input' })
    const id = randomUUID()
    if (!(await repo.createUser(id, body.data.email, await hash(body.data.password)))) return reply.code(409).send({ error: 'email_taken' })
    await issueRefresh(id, reply)
    return { token: accessFor(id) }
  })

  app.post('/auth/login', authLimit, async (req, reply) => {
    const body = creds.safeParse(req.body)
    if (!body.success) return reply.code(400).send({ error: 'invalid_input' })
    const u = await repo.findUserByEmail(body.data.email)
    // Always do the hashing work so response time doesn't reveal whether an email is registered.
    const ok = await verify(body.data.password, u?.passwordHash ?? DUMMY_HASH)
    if (!u || !ok) return reply.code(401).send({ error: 'bad_credentials' })
    await issueRefresh(u.id, reply)
    return { token: accessFor(u.id) }
  })

  // Rotating refresh tokens: each use returns a new token. Presenting an already-used token means it was
  // copied (or a client lost the response); outside a short grace window we revoke the whole session family.
  app.post('/auth/refresh', authLimit, async (req, reply) => {
    if (!originOk(req)) return reply.code(403).send({ error: 'bad_origin' })
    const raw = req.cookies[COOKIE]
    if (!raw) return reply.code(401).send({ error: 'no_session' })
    const rec = await repo.findRefresh(sha256(raw))
    if (!rec || rec.expiresAt < Date.now()) { clearCookie(reply); return reply.code(401).send({ error: 'no_session' }) }

    if (rec.usedAt !== null) {
      // Two tabs refreshing at once is normal: the loser just retries with the cookie the winner set.
      if (Date.now() - rec.usedAt > grace) { await repo.revokeFamily(rec.familyId); clearCookie(reply) }
      return reply.code(401).send({ error: 'no_session' })
    }
    if (!(await repo.markRefreshUsed(rec.tokenHash, Date.now()))) return reply.code(401).send({ error: 'no_session' }) // lost the race
    await issueRefresh(rec.userId, reply, rec.familyId)
    return { token: accessFor(rec.userId) }
  })

  app.post('/auth/logout', async (req, reply) => {
    if (!originOk(req)) return reply.code(403).send({ error: 'bad_origin' })
    const raw = req.cookies[COOKIE]
    if (raw) { const rec = await repo.findRefresh(sha256(raw)); if (rec) await repo.revokeFamily(rec.familyId) }
    clearCookie(reply)
    return reply.code(204).send()
  })

  app.post('/sync', { onRequest: [(r) => r.jwtVerify()], config: { rateLimit: { max: o.syncRatePerMin ?? 240, timeWindow: '1 minute', keyGenerator: (r: FastifyRequest) => (r.user as { sub?: string } | undefined)?.sub ?? r.ip } } }, async (req, reply) => {
    const body = syncRequestSchema.safeParse(req.body)
    if (!body.success) return reply.code(400).send({ error: 'invalid_input' })
    const res = await repo.sync((req.user as { sub: string }).sub, body.data.cursor, body.data.changes)
    if ('resync' in res) return reply.code(409).send({ error: 'resync_required' })
    return res
  })

  // ---- Web Push: lets a timer notification arrive even when the app is closed ----
  const authed = { onRequest: [(r: FastifyRequest) => r.jwtVerify()] }
  const uid = (r: FastifyRequest) => (r.user as { sub: string }).sub
  app.get('/push/key', authed, async (_req, reply) => (o.push ? { publicKey: o.push.publicKey } : reply.code(404).send({ error: 'push_not_configured' })))
  app.post('/push/subscribe', authed, async (req, reply) => {
    if (!o.push) return reply.code(404).send({ error: 'push_not_configured' })
    const body = subscribeSchema.safeParse(req.body)
    if (!body.success || !endpointAllowed(body.data.endpoint, o.push.extraHosts)) return reply.code(400).send({ error: 'invalid_subscription' })
    if ((await repo.listPushSubs(uid(req))).length >= MAX_SUBS_PER_USER) return reply.code(429).send({ error: 'too_many_subscriptions' })
    await repo.savePushSub(uid(req), { endpoint: body.data.endpoint, p256dh: body.data.keys.p256dh, auth: body.data.keys.auth })
    return reply.code(204).send()
  })
  app.post('/push/unsubscribe', authed, async (req, reply) => {
    const ep = (req.body as { endpoint?: unknown } | null)?.endpoint
    if (typeof ep !== 'string') return reply.code(400).send({ error: 'invalid_input' })
    // Only remove the caller's own subscription.
    if ((await repo.listPushSubs(uid(req))).some((s) => s.endpoint === ep)) await repo.deletePushSub(ep)
    return reply.code(204).send()
  })
  app.put('/push/schedule', authed, async (req, reply) => {
    if (!o.push) return reply.code(404).send({ error: 'push_not_configured' })
    const body = scheduleSchema.safeParse(req.body)
    const now = Date.now()
    if (!body.success || body.data.fireAt > now + MAX_SCHEDULE_AHEAD_MS || body.data.fireAt < now - 60_000) return reply.code(400).send({ error: 'invalid_input' })
    await repo.schedulePush(uid(req), 'timer', body.data.fireAt, body.data.title, body.data.body)
    return reply.code(204).send()
  })
  app.delete('/push/schedule', authed, async (req, reply) => { await repo.cancelPush(uid(req), 'timer'); return reply.code(204).send() })

  // Serve the built PWA from the same origin. Hashed assets are immutable; the shell and service worker must revalidate.
  if (o.staticDir && existsSync(join(o.staticDir, 'index.html'))) {
    await app.register(fastifyStatic, {
      root: o.staticDir,
      setHeaders: (res, path) => {
        res.header('Cache-Control', path.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache')
      },
    })
    app.setNotFoundHandler((req, reply) => {
      if (req.method === 'GET' && !['/auth', '/sync', '/push', '/health'].some((p) => req.url.startsWith(p))) return reply.header('Cache-Control', 'no-cache').sendFile('index.html')
      return reply.code(404).send({ error: 'not_found' })
    })
  }

  return app
}
