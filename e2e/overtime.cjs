// "Keep going": finish a pomodoro, keep working past the alarm, extend the same session instead of losing the time. Fake clock.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const BASE = process.env.BASE_URL || 'http://localhost:8787'
const step = (n) => console.log('✓', n)
;(async () => {
  const browser = await chromium.launch()
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage(); const errors = []
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.clock.install(); await page.goto(BASE); await page.waitForSelector('.timer')
  assert.equal(await page.locator('[data-testid=keep-going]').count(), 0)
  await page.click('button:text("Start")'); await page.clock.runFor(25 * 60_000 + 1000)
  await page.waitForSelector('[data-testid=keep-going]'); assert.match(await page.textContent('.today-line'), /1 session.*25 min/); step('after the alarm the 25 min session is saved and "Keep going" is offered')

  await page.clock.runFor(10 * 60_000) // you kept working
  await page.click('[data-testid=keep-going]'); await page.waitForSelector('button:text("Finish")')
  assert.equal(await page.locator('[data-testid=keep-going]').count(), 0)
  assert.match(await page.textContent('.time'), /^3[45]:/); step('it continues as a stopwatch that already counts the time since the start (about 35 min)')

  await page.clock.runFor(5 * 60_000); await page.click('button:text("Finish")')
  await page.waitForFunction(() => /1 session/.test(document.querySelector('.today-line')?.textContent ?? '') && /4[01] min/.test(document.querySelector('.today-line')?.textContent ?? ''))
  step('finishing rewrites the SAME session as about 40 min: still one session, nothing double counted')
  assert.ok(await page.locator('.modes button.on:text("Pomodoro")').count() > 0, 'back on the Pomodoro timer'); step('the timer is back on Pomodoro, not stuck on the stopwatch')
  assert.equal(await page.locator('[data-testid=keep-going]').count(), 0)

  assert.deepEqual(errors, [], 'no console errors')
  await browser.close(); console.log('\nOVERTIME E2E PASSED')
})().catch((e) => { console.error(e); process.exit(1) })
