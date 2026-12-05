// The "forgot to start the timer" banner: appears after the idle period, offers retro logging, can be snoozed. Fake clock, no waiting.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const BASE = process.env.BASE_URL || 'http://localhost:8787'
const step = (n) => console.log('✓', n)

;(async () => {
  const browser = await chromium.launch()
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  const page = await ctx.newPage(); const errors = []
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.addInitScript(() => localStorage.setItem('focus-todo-nudge', JSON.stringify({ on: true, idleMin: 5, fromHour: 0, toHour: 24 })))
  await page.clock.install()
  await page.goto(BASE); await page.waitForSelector('.timer')
  assert.equal(await page.locator('[data-testid=idle-nudge]').count(), 0)
  await page.clock.runFor(3 * 60_000); assert.equal(await page.locator('[data-testid=idle-nudge]').count(), 0); step('no banner before the idle period')
  await page.clock.runFor(3 * 60_000); await page.waitForSelector('[data-testid=idle-nudge]'); step('the banner appears after 5 idle minutes')

  await page.click('[data-testid=idle-nudge] button:text("Not now")'); assert.equal(await page.locator('[data-testid=idle-nudge]').count(), 0)
  await page.clock.runFor(3 * 60_000); assert.equal(await page.locator('[data-testid=idle-nudge]').count(), 0)
  await page.clock.runFor(3 * 60_000); await page.waitForSelector('[data-testid=idle-nudge]'); step('"Not now" keeps it quiet for one idle period, then it returns')

  await page.click('[data-testid=idle-nudge] [data-retro="25"]'); assert.equal(await page.locator('[data-testid=idle-nudge]').count(), 0)
  assert.match(await page.textContent('.today-line'), /1 session.*25 min/); step('"I worked 25 min" logs a session and dismisses the banner')

  await page.clock.runFor(6 * 60_000); await page.waitForSelector('[data-testid=idle-nudge]')
  await page.click('[data-testid=idle-nudge] button:text("Start now")')
  await page.waitForFunction(() => document.querySelector('[data-testid=idle-nudge]') === null); assert.ok(await page.locator('button:text("Pause")').count() > 0, 'timer running'); step('"Start now" starts the timer')
  await page.clock.runFor(10 * 60_000); assert.equal(await page.locator('[data-testid=idle-nudge]').count(), 0); step('no nagging while the timer runs')

  assert.deepEqual(errors, [], 'no console errors')
  await browser.close(); console.log('\nNUDGE E2E PASSED')
})().catch((e) => { console.error(e); process.exit(1) })
