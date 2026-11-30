import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { sendNotification } from 'web-push'
import { buildApp } from './app.js'
import { deliverDuePush, type PushSender } from './push.js'
import { postgresRepo } from './postgres.js'
import { sqliteRepo } from './sqlite.js'

const prod = process.env.NODE_ENV === 'production'
const secret = process.env.JWT_SECRET
if (prod && (!secret || secret.length < 32)) throw new Error('JWT_SECRET (at least 32 characters) is required in production')

// DATABASE_URL -> Postgres (production). Otherwise a local SQLite file (development).
const repo = process.env.DATABASE_URL
  ? postgresRepo(process.env.DATABASE_URL, { max: Number(process.env.PG_POOL_MAX ?? 10) })
  : sqliteRepo(process.env.DB_PATH ?? 'focus.db')

// Web Push is optional: set VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY (generate with `npx web-push generate-vapid-keys`).
const vapid = process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY
  ? { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY, subject: process.env.VAPID_SUBJECT ?? 'mailto:admin@example.com' }
  : null

// Development conveniences (never applied in production, where both must be set explicitly):
//  * accept the Vite dev server (http://localhost:5173) as a browser origin
//  * if the app has been built (`npm run build` in the repo root), serve it, so ONE process on ONE port is the whole app
const builtApp = fileURLToPath(new URL('../../dist', import.meta.url))
const staticDir = process.env.STATIC_DIR ?? (!prod && existsSync(`${builtApp}/index.html`) ? builtApp : undefined)
const corsOrigin = process.env.CORS_ORIGIN ?? (!prod ? 'http://localhost:5173' : undefined)

const app = await buildApp(repo, {
  push: vapid ? { publicKey: vapid.publicKey } : undefined,
  jwtSecret: secret ?? 'dev-only-secret',
  corsOrigin,
  staticDir,
  secureCookies: prod,
  trustProxy: process.env.TRUST_PROXY === '1',
  accessTtlSeconds: Number(process.env.ACCESS_TTL_SECONDS) || undefined, // default 15 min; tests shorten it
  logger: true,
})

// Housekeeping. Tombstones are kept 90 days; a client offline longer is told to resync (409) instead of
// silently resurrecting deleted records.
const TOMBSTONE_DAYS = Number(process.env.TOMBSTONE_DAYS ?? 90)
const housekeeping = async () => {
  try {
    const t = await repo.purgeTombstones(TOMBSTONE_DAYS * 86_400_000)
    const r = await repo.purgeExpiredRefresh(Date.now())
    app.log.info({ tombstonesPurged: t, refreshTokensPurged: r }, 'housekeeping')
  } catch (e) { app.log.error(e, 'housekeeping failed') }
}
const timer = setInterval(housekeeping, 24 * 3600_000)
timer.unref()

// Push scheduler: every few seconds deliver the notifications that are due. Claiming is atomic, so running
// several app instances is safe (each job goes to exactly one).
let pushTimer: NodeJS.Timeout | undefined
if (vapid) {
  const send: PushSender = (sub, payload) =>
    sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(payload), { TTL: 120, vapidDetails: vapid }).then(() => undefined)
  pushTimer = setInterval(() => { deliverDuePush(repo, send, Date.now(), app.log).catch((e) => app.log.error(e, 'push scheduler')) }, 5000)
  pushTimer.unref()
}

// Graceful shutdown: stop accepting, finish in-flight requests, close the DB.
for (const sig of ['SIGTERM', 'SIGINT'] as const) {
  process.on(sig, async () => { clearInterval(timer); if (pushTimer) clearInterval(pushTimer); await app.close(); await repo.close(); process.exit(0) })
}

await app.listen({ port: Number(process.env.PORT ?? 8787), host: '0.0.0.0' })
