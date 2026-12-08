// Backup and restore: download a file, "lose" all data (a brand-new browser profile), restore it, and nothing gets duplicated.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs'), os = require('node:os'), path = require('node:path')
const BASE = process.env.BASE_URL || 'http://localhost:8787'
const step = (n) => console.log('✓', n)
const titles = (p) => p.$$eval('li.task .task-title, li.task [data-testid=task-title]', (els) => els.map((e) => e.textContent.trim())).catch(() => [])
;(async () => {
  const browser = await chromium.launch(); const errors = []
  const open = async () => { const ctx = await browser.newContext({ viewport: { width: 1300, height: 900 }, acceptDownloads: true }); const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text())); await p.goto(BASE); await p.waitForSelector('#quick-add'); return p }
  const A = await open()
  for (const t of ['Write report', 'Buy milk #in']) { await A.fill('#quick-add', t); await A.press('#quick-add', 'Enter') }
  await A.waitForFunction(() => document.querySelectorAll('li.task').length === 2)
  await A.click('nav button:text("Settings")'); await A.waitForSelector('[data-testid=backup-panel]')
  assert.match(await A.textContent('[data-testid=last-backup]'), /never made a backup/); assert.ok(await A.isVisible('[data-testid=storage-state]'))
  await A.waitForTimeout(600) // let the last save land
  const [dl] = await Promise.all([A.waitForEvent('download'), A.click('[data-testid=backup-download]')])
  const file = path.join(os.tmpdir(), `backup-${Date.now()}.json`); await dl.saveAs(file)
  assert.match(dl.suggestedFilename(), /^focus-todo-backup-\d{4}-\d{2}-\d{2}\.json$/)
  const json = JSON.parse(fs.readFileSync(file, 'utf8')); assert.equal(json.app, 'focus-todo'); assert.equal(json.data.tasks.length, 2)
  assert.match(await A.textContent('[data-testid=last-backup]'), /today/); step('a backup file downloads, holds both tasks, and "last backup" updates')

  // everything is gone: a fresh browser profile
  const B = await open(); assert.equal(await B.locator('li.task').count(), 0); step('a new browser profile starts empty (the lost-data situation)')
  await B.click('nav button:text("Settings")'); await B.waitForSelector('[data-testid=backup-panel]')
  fs.writeFileSync(file + '.bad', 'this is not a backup'); await B.setInputFiles('[data-testid=backup-file]', file + '.bad')
  await B.waitForSelector('[data-testid=backup-msg]'); assert.match(await B.textContent('[data-testid=backup-msg]'), /not valid JSON/); assert.equal(await B.locator('[data-testid=restore-preview]').count(), 0); step('a damaged file is refused with a clear message')
  await B.setInputFiles('[data-testid=backup-file]', file); await B.waitForSelector('[data-testid=restore-preview]')
  assert.match(await B.textContent('[data-testid=restore-preview]'), /2 tasks/); assert.match(await B.textContent('[data-testid=restore-preview]'), /add 2 and update 0/); step('restoring shows what it found and what it will do before changing anything')
  await B.click('[data-testid=restore-confirm]'); await B.waitForFunction(() => /Restored: 2 added/.test(document.querySelector('[data-testid=backup-msg]')?.textContent ?? ''))
  await B.click('nav button:text("Tasks")'); await B.waitForFunction(() => document.querySelectorAll('li.task').length === 2)
  assert.ok((await B.textContent('.tasks')).includes('Write report')); assert.ok((await B.textContent('.tasks')).includes('Buy milk')); step('both tasks are back')
  await B.click('nav button:text("Settings")'); await B.setInputFiles('[data-testid=backup-file]', file); await B.waitForSelector('[data-testid=restore-preview]')
  assert.match(await B.textContent('[data-testid=restore-preview]'), /add 0 and update 0/); await B.click('[data-testid=restore-confirm]')
  await B.click('nav button:text("Tasks")'); assert.equal(await B.locator('li.task').count(), 2); step('restoring the same file again changes nothing (no duplicates)')
  await B.waitForTimeout(600); await B.reload(); await B.waitForSelector('#quick-add'); assert.equal(await B.locator('li.task').count(), 2); step('the restored data survives a reload')
  // The reminder: quiet for a new user, asks once there is real data and no backup, goes away after one, and "Tomorrow" snoozes it.
  const R = await open(); await R.waitForSelector('#quick-add'); assert.equal(await R.locator('[data-testid=backup-reminder]').count(), 0); step('a brand-new app does not nag about backups')
  for (const t of ['a', 'b', 'c', 'd', 'e', 'f']) { await R.fill('#quick-add', `Task ${t}`); await R.press('#quick-add', 'Enter') }
  await R.waitForSelector('[data-testid=backup-reminder]'); assert.match(await R.textContent('[data-testid=backup-reminder]'), /never made a backup/)
  await R.click('[data-testid=backup-reminder] button:text("Tomorrow")'); await R.waitForFunction(() => !document.querySelector('[data-testid=backup-reminder]')); step('"Tomorrow" hides the reminder')
  await R.evaluate(() => localStorage.removeItem('focus-todo-backup-snooze')); await R.reload(); await R.waitForSelector('[data-testid=backup-reminder]')
  const [dl2] = await Promise.all([R.waitForEvent('download'), R.click('[data-testid=backup-reminder] button:text("Download backup")')]); assert.match(dl2.suggestedFilename(), /^focus-todo-backup-/)
  await R.waitForFunction(() => !document.querySelector('[data-testid=backup-reminder]')); step('downloading from the reminder saves the file and the reminder goes away')
  await R.evaluate(() => localStorage.setItem('focus-todo-last-backup', String(Date.now() - 8 * 86400000))); await R.reload(); await R.waitForSelector('[data-testid=backup-reminder]')
  assert.match(await R.textContent('[data-testid=backup-reminder]'), /8 days ago/); step('a week later it asks again')
  assert.deepEqual(errors, [], 'no console errors'); await browser.close(); console.log('\nBACKUP E2E PASSED')
})().catch((e) => { console.error(e); process.exit(1) })
