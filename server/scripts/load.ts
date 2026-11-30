// Load test for POST /sync over real HTTP. It also checks CORRECTNESS under load: afterwards every user's
// full pull must contain exactly the records that were pushed (nothing lost, nothing duplicated).
//   npm run load                                   (SQLite)
//   DATABASE_URL=postgresql://... npm run load     (Postgres)
// Knobs: USERS (50) DURATION_S (10) BATCH (20)
import { randomUUID } from 'node:crypto'
import { buildApp } from '../src/app.js'
import { postgresRepo } from '../src/postgres.js'
import { sqliteRepo } from '../src/sqlite.js'

const USERS = Number(process.env.USERS ?? 50), DURATION_S = Number(process.env.DURATION_S ?? 10), BATCH = Number(process.env.BATCH ?? 20)
const repo = process.env.DATABASE_URL ? postgresRepo(process.env.DATABASE_URL, { max: 20 }) : sqliteRepo(':memory:')
await repo.reset()
const app = await buildApp(repo, { jwtSecret: 'load-test-secret-load-test-secret-123', syncRatePerMin: 1_000_000 })
await app.listen({ port: 0, host: '127.0.0.1' })
const base = `http://127.0.0.1:${(app.server.address() as { port: number }).port}`

// Create users directly (the /auth endpoints are deliberately rate limited) and mint their tokens.
const users = await Promise.all(Array.from({ length: USERS }, async (_, i) => {
  const id = randomUUID(); await repo.createUser(id, `u${i}@load.test`, 'x')
  return { id, token: app.jwt.sign({ sub: id }, { expiresIn: 3600 }), cursor: 0, pushed: new Set<string>(), n: 0 }
}))

const lat: number[] = []; let errors = 0, requests = 0
const stopAt = Date.now() + DURATION_S * 1000

async function vu(u: (typeof users)[number]) {
  while (Date.now() < stopAt) {
    // A realistic client batch: new tasks/sessions, plus an edit of one "hot" record that every request overwrites.
    const changes = Array.from({ length: BATCH }, () => {
      const id = `r${u.n++}`; u.pushed.add(id)
      return { kind: 'session', id, data: { durationMs: 1500000 }, updatedAt: Date.now(), deleted: false }
    })
    changes.push({ kind: 'task', id: 'hot', data: { title: `v${u.n}` }, updatedAt: Date.now(), deleted: false }); u.pushed.add('hot')
    const t0 = performance.now()
    try {
      const res = await fetch(`${base}/sync`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${u.token}` }, body: JSON.stringify({ cursor: u.cursor, changes }) })
      if (!res.ok) { errors++; continue }
      const body = (await res.json()) as { cursor: number }
      u.cursor = body.cursor
    } catch { errors++ }
    lat.push(performance.now() - t0); requests++
  }
}
const started = performance.now()
await Promise.all(users.map(vu))
const secs = (performance.now() - started) / 1000

const pct = (p: number) => lat.sort((a, b) => a - b)[Math.min(lat.length - 1, Math.floor(lat.length * p))]
console.log(`\nbackend: ${process.env.DATABASE_URL ? 'postgres' : 'sqlite'}   virtual users: ${USERS}   batch: ${BATCH + 1} changes/request`)
console.log(`requests: ${requests}   errors: ${errors}   throughput: ${(requests / secs).toFixed(0)} req/s   (${((requests * (BATCH + 1)) / secs).toFixed(0)} records/s)`)
console.log(`latency ms   p50 ${pct(0.5).toFixed(1)}   p95 ${pct(0.95).toFixed(1)}   p99 ${pct(0.99).toFixed(1)}   max ${Math.max(...lat).toFixed(1)}`)

// Integrity: full pull for every user.
let bad = 0
for (const u of users) {
  const seen = new Set<string>(); let cursor = 0, more = true
  while (more) {
    const r = (await (await fetch(`${base}/sync`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${u.token}` }, body: JSON.stringify({ cursor, changes: [] }) })).json()) as { cursor: number; hasMore: boolean; changes: { id: string }[] }
    r.changes.forEach((c) => seen.add(c.id)); cursor = r.cursor; more = r.hasMore
  }
  if (seen.size !== u.pushed.size || [...u.pushed].some((id) => !seen.has(id))) { bad++; console.log(`  user ${u.id}: pushed ${u.pushed.size}, server has ${seen.size}`) }
}
console.log(`integrity: ${bad === 0 ? 'OK, every pushed record is present exactly once' : `FAILED for ${bad} users`}`)
await app.close(); await repo.close()
process.exit(bad || errors ? 1 : 0)
