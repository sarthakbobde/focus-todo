// The play button on a task: picks it and starts the timer; pauses/resumes; switches a running session to another task.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const BASE = process.env.BASE_URL || 'http://localhost:8787'
const step = (n) => console.log('✓', n)
;(async () => {
  const browser = await chromium.launch()
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage(); const errors = []
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.clock.install(); await page.goto(BASE); await page.waitForSelector('#quick-add')
  for (const t of ['Alpha', 'Beta']) { await page.fill('#quick-add', t); await page.press('#quick-add', 'Enter') }
  const play = (name) => page.locator(`.task:has-text("${name}") .play`)
  await play('Alpha').click(); await page.waitForSelector('.task.active:has-text("Alpha")')
  assert.ok(await page.locator('button:text("Pause")').count() > 0, 'timer running'); assert.match(await play('Alpha').getAttribute('aria-label'), /^Pause/); step('play picks the task and starts the timer')
  await play('Beta').click(); await page.waitForSelector('.task.active:has-text("Beta")'); assert.ok(await page.locator('button:text("Pause")').count() > 0); step('while running, another task\'s button moves the timer to it without stopping')
  await play('Beta').click(); await page.waitForSelector('button:text("Resume"), button:text("Start")'); assert.match(await play('Beta').getAttribute('aria-label'), /^Resume/); step('the active task button pauses, then resumes')
  assert.deepEqual(errors, [], 'no console errors')
  await browser.close(); console.log('\nTASK PLAY E2E PASSED')
})().catch((e) => { console.error(e); process.exit(1) })
