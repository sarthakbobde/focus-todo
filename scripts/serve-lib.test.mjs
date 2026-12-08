import { mkdtempSync, readFileSync, readdirSync, writeFileSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { describe, expect, it } from 'vitest'
import { backupDb, ensureEnv, formatEnv, parseEnv } from './serve-lib.mjs'

const tmp = () => mkdtempSync(join(tmpdir(), 'serve-'))

describe('env file', () => {
  it('parses lines, comments and quotes, and round-trips', () => {
    expect(parseEnv('# hi\nA=1\n\nB = "two words"\nC=x=y\n')).toEqual({ A: '1', B: 'two words', C: 'x=y' })
    expect(parseEnv(formatEnv({ A: '1', B: '2' }))).toEqual({ A: '1', B: '2' })
  })
  it('creates strong secrets once and keeps them on later runs', () => {
    const dir = tmp(), file = join(dir, '.env'), serverDir = join(process.cwd(), 'server')
    const a = ensureEnv(file, serverDir)
    expect(a.created).toBe(true); expect(a.env.JWT_SECRET.length).toBeGreaterThanOrEqual(32); expect(a.env.VAPID_PUBLIC_KEY).toBeTruthy(); expect(a.env.VAPID_PRIVATE_KEY).toBeTruthy()
    if (process.platform !== 'win32') expect(statSync(file).mode & 0o077).toBe(0) // not readable by other users
    const b = ensureEnv(file, serverDir)
    expect(b.created).toBe(false); expect(b.env.JWT_SECRET).toBe(a.env.JWT_SECRET) // same secret: devices stay signed in
  })
  it('keeps extra settings you added (such as PORT) and fixes a too-short secret', () => {
    const dir = tmp(), file = join(dir, '.env'), serverDir = join(process.cwd(), 'server')
    writeFileSync(file, 'PORT=9000\nJWT_SECRET=short\n')
    const r = ensureEnv(file, serverDir)
    expect(r.env.PORT).toBe('9000'); expect(r.env.JWT_SECRET.length).toBeGreaterThanOrEqual(32)
    expect(readFileSync(file, 'utf8')).toContain('PORT=9000')
  })
})

describe('database backups', () => {
  const seed = (path) => { const db = new DatabaseSync(path); db.exec('PRAGMA journal_mode = WAL; CREATE TABLE t (x TEXT); INSERT INTO t VALUES (\'hello\')'); db.close() }
  it('writes a readable snapshot, only once per day, and keeps the newest N', () => {
    const dir = tmp(), db = join(dir, 'focus.db'), out = join(dir, 'backups'); seed(db)
    const day = (n) => new Date(2026, 11, n, 12)
    const first = backupDb(db, out, 3, day(1)); expect(first).toBeTruthy()
    expect(new DatabaseSync(first, { readOnly: true }).prepare('SELECT x FROM t').get().x).toBe('hello') // the copy really contains the data
    expect(backupDb(db, out, 3, day(1))).toBeNull() // same day: nothing new
    for (const n of [2, 3, 4, 5]) backupDb(db, out, 3, day(n))
    expect(readdirSync(out).sort()).toEqual(['focus-2026-12-03.db', 'focus-2026-12-04.db', 'focus-2026-12-05.db'])
  })
  it('does nothing when there is no database yet', () => { expect(backupDb(join(tmp(), 'missing.db'), join(tmp(), 'b'))).toBeNull() })
})
