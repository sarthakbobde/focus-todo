import { buildApp } from './app.js'
import { postgresRepo } from './postgres.js'
import { sqliteRepo } from './sqlite.js'

const prod = process.env.NODE_ENV === 'production'
const secret = process.env.JWT_SECRET
if (prod && (!secret || secret.length < 32)) throw new Error('JWT_SECRET (at least 32 characters) is required in production')

// DATABASE_URL -> Postgres (production). Otherwise a local SQLite file (development).
const repo = process.env.DATABASE_URL
  ? postgresRepo(process.env.DATABASE_URL, { max: Number(process.env.PG_POOL_MAX ?? 10) })
  : sqliteRepo(process.env.DB_PATH ?? 'focus.db')

const app = await buildApp(repo, {
  jwtSecret: secret ?? 'dev-only-secret',
  corsOrigin: process.env.CORS_ORIGIN,
  staticDir: process.env.STATIC_DIR,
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

// Graceful shutdown: stop accepting, finish in-flight requests, close the DB.
for (const sig of ['SIGTERM', 'SIGINT'] as const) {
  process.on(sig, async () => { clearInterval(timer); await app.close(); await repo.close(); process.exit(0) })
}

await app.listen({ port: Number(process.env.PORT ?? 8787), host: '0.0.0.0' })
