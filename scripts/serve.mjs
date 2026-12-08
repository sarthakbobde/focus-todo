// Runs Focus To-Do as a small always-on server on your own computer (`npm run serve`).
//   1. creates server/.env on first run (a login secret and push keys) so devices stay signed in between restarts
//   2. builds the app if it has not been built yet (or with --build)
//   3. starts the server in production mode and restarts it if it crashes
//   4. keeps a daily copy of the database in server/backups (the newest 14)
// Your data stays in server/focus.db, the same file `npm run app` uses.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { backupDb, ensureEnv } from './serve-lib.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const serverDir = join(root, 'server')
const envFile = process.env.FOCUS_ENV_FILE ?? join(serverDir, '.env')
const log = (m) => console.log(`[serve ${new Date().toLocaleTimeString()}] ${m}`)

const { env: saved, created } = ensureEnv(envFile, serverDir)
if (created) log(`created ${envFile} (keep it private; it is not committed to git)`)

if (process.argv.includes('--build') || !existsSync(join(root, 'dist', 'index.html'))) {
  log('building the app (about a minute) ...')
  // shell:true lets Windows find npm.cmd
  const r = spawnSync('npm', ['run', 'build'], { cwd: root, stdio: 'inherit', shell: true })
  if (r.status !== 0) { log('build failed, not starting'); process.exit(1) }
}

const port = process.env.PORT ?? saved.PORT ?? '8787'
const dbPath = process.env.DB_PATH ?? saved.DB_PATH ?? join(serverDir, 'focus.db')
const env = {
  ...process.env, ...saved,
  NODE_ENV: 'production',
  PORT: port, DB_PATH: dbPath,
  STATIC_DIR: join(root, 'dist'), // one process serves both the app and the API, so no CORS and cookies stay first-party
  TRUST_PROXY: '1', // `tailscale serve` sits in front of us; trust its forwarded client address for rate limits
}

const backups = () => {
  try { const f = backupDb(dbPath, join(serverDir, 'backups')); if (f) log(`database backup written: ${f}`) } catch (e) { log(`backup failed: ${e.message}`) }
}
backups()
setInterval(backups, 6 * 3600_000).unref() // checked every 6 h; at most one file per day is written

let child, stopping = false
const tsx = join(serverDir, 'node_modules', 'tsx', 'dist', 'cli.mjs')
const run = () => {
  log(`starting on http://localhost:${port}`)
  child = spawn(process.execPath, [tsx, join('src', 'index.ts')], { cwd: serverDir, env, stdio: 'inherit' })
  child.on('exit', (code) => {
    if (stopping) process.exit(0)
    log(`server stopped (code ${code}); restarting in 3 s`)
    setTimeout(run, 3000)
  })
}
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { stopping = true; child?.kill(sig) })
run()
