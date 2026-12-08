// The testable pieces of scripts/serve.mjs: reading and creating the .env file, and rotating database backups.
// Kept free of side effects at import time so the unit tests can call them directly.
import { randomBytes } from 'node:crypto'
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'

/** KEY=VALUE lines to an object. Blank lines and # comments are ignored; surrounding quotes are removed. */
export function parseEnv(text) {
  const out = {}
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const i = line.indexOf('=')
    if (i < 1) continue
    out[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^(['"])(.*)\1$/, '$2')
  }
  return out
}

/** Object back to KEY=VALUE lines. */
export const formatEnv = (o) => Object.entries(o).map(([k, v]) => `${k}=${v}`).join('\n') + '\n'

/**
 * Makes sure the env file holds the secrets production needs, creating whatever is missing, and returns the settings.
 *  - JWT_SECRET signs login tokens. It must stay the same between runs, or every device is signed out.
 *  - VAPID keys let the server send Web Push notifications. Generated once with the web-push package the server already depends on.
 * `serverDir` is where web-push is installed (server/), so we load it from there.
 */
export function ensureEnv(file, serverDir) {
  const have = existsSync(file) ? parseEnv(readFileSync(file, 'utf8')) : {}
  let changed = false
  if (!have.JWT_SECRET || have.JWT_SECRET.length < 32) { have.JWT_SECRET = randomBytes(48).toString('base64url'); changed = true }
  if (!have.VAPID_PUBLIC_KEY || !have.VAPID_PRIVATE_KEY) {
    const webPush = createRequire(join(serverDir, 'package.json'))('web-push')
    const keys = webPush.generateVAPIDKeys()
    have.VAPID_PUBLIC_KEY = keys.publicKey; have.VAPID_PRIVATE_KEY = keys.privateKey
    have.VAPID_SUBJECT ??= 'mailto:admin@example.com'; changed = true
  }
  if (changed) {
    writeFileSync(file, formatEnv(have), { mode: 0o600 }) // owner-only on systems that support it
    try { chmodSync(file, 0o600) } catch { /* Windows ignores POSIX modes */ }
  }
  return { env: have, created: changed }
}

const stamp = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/**
 * One consistent copy of the live SQLite database, at most one per calendar day, keeping the newest `keep`.
 * VACUUM INTO writes a clean snapshot while the server is still running (in WAL mode readers never block writers),
 * which is safer than copying the .db file by hand: a plain copy can miss data still sitting in the -wal file.
 * Returns the path written, or null when there was nothing to do.
 */
export function backupDb(dbPath, dir, keep = 14, now = new Date()) {
  if (!existsSync(dbPath)) return null
  mkdirSync(dir, { recursive: true })
  const target = join(dir, `focus-${stamp(now)}.db`)
  let written = null
  if (!existsSync(target)) {
    const db = new DatabaseSync(dbPath) // a normal open, which only reads here: a read-only open of a WAL database can fail when the server is not running
    try { db.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`); written = target } finally { db.close() }
  }
  const old = readdirSync(dir).filter((f) => /^focus-\d{4}-\d{2}-\d{2}\.db$/.test(f)).sort() // names sort by date
  for (const f of old.slice(0, Math.max(0, old.length - keep))) rmSync(join(dir, f), { force: true })
  return written
}
