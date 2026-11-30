import cors from '@fastify/cors'
import jwt from '@fastify/jwt'
import rateLimit from '@fastify/rate-limit'
import Fastify from 'fastify'
import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import type { Db } from './db.js'
import { sync, syncRequestSchema } from './sync.js'

const creds = z.object({ email: z.string().email().max(254).toLowerCase(), password: z.string().min(8).max(200) })

function hash(pw: string) {
  const salt = randomBytes(16)
  return `${salt.toString('hex')}:${scryptSync(pw, salt, 64).toString('hex')}`
}
function verify(pw: string, stored: string) {
  const [salt, key] = stored.split(':')
  const a = scryptSync(pw, Buffer.from(salt, 'hex'), 64)
  return timingSafeEqual(a, Buffer.from(key, 'hex'))
}

export async function buildApp(db: Db, opts: { jwtSecret: string; corsOrigin?: string; logger?: boolean }) {
  const app = Fastify({ logger: opts.logger ?? false, bodyLimit: 1_000_000 })
  await app.register(cors, { origin: opts.corsOrigin ?? true })
  await app.register(jwt, { secret: opts.jwtSecret, sign: { expiresIn: '30d' } })
  await app.register(rateLimit, { global: false })

  app.get('/health', async () => ({ ok: true }))

  const authLimit = { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }

  app.post('/auth/register', authLimit, async (req, reply) => {
    const body = creds.safeParse(req.body)
    if (!body.success) return reply.code(400).send({ error: 'invalid_input' })
    const id = randomUUID()
    try {
      db.prepare('INSERT INTO users (id, email, password_hash) VALUES (?,?,?)').run(id, body.data.email, hash(body.data.password))
    } catch {
      return reply.code(409).send({ error: 'email_taken' })
    }
    return { token: app.jwt.sign({ sub: id }) }
  })

  app.post('/auth/login', authLimit, async (req, reply) => {
    const body = creds.safeParse(req.body)
    if (!body.success) return reply.code(400).send({ error: 'invalid_input' })
    const u = db.prepare('SELECT id, password_hash FROM users WHERE email=?').get(body.data.email) as
      | { id: string; password_hash: string } | undefined
    if (!u || !verify(body.data.password, u.password_hash)) return reply.code(401).send({ error: 'bad_credentials' })
    return { token: app.jwt.sign({ sub: u.id }) }
  })

  app.post('/sync', { onRequest: [(r) => r.jwtVerify()] }, async (req, reply) => {
    const body = syncRequestSchema.safeParse(req.body)
    if (!body.success) return reply.code(400).send({ error: 'invalid_input' })
    const userId = (req.user as { sub: string }).sub
    return sync(db, userId, body.data.cursor, body.data.changes)
  })

  return app
}
