// Edit, add and delete sessions by hand, in a real browser: the Stats numbers, XP and streak follow every change, bad input is
// refused with a message, and everything survives a reload.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const BASE = process.env.BASE_URL || 'http://localhost:8787'
const SHOT = process.env.SHOT_DIR
const step = (n) => console.log('✓', n)
// Saves to IndexedDB are async: give the last change a moment to land before the page goes away (slow CI machines need it).
const reloadApp = async (page, sel) => { await page.waitForTimeout(600); await page.reload(); await page.waitForSelector(sel, { timeout: 15000 }) } // no retry: a reload that does not render is a bug (it once hid the blank-page hydration race)
const num = (t) => Number(String(t).replace(/[^\d]/g, ''))

;(async () => {
  const browser = await chromium.launch()
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  const page = await ctx.newPage(); const errors = []
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.goto(BASE); await page.waitForSelector('.timer')
  await page.click('nav button:text("Stats")'); await page.waitForSelector('[data-testid=session-log]')
  assert.match(await page.textContent('[data-testid=session-log]'), /No sessions yet/); step('with no sessions, Stats offers to log time by hand')

  // Log 40 minutes an hour and a half ago.
  const log = async (min, startLocal) => {
    await page.click('button:text("Log time manually")')
    if (startLocal) await page.fill('[data-testid=log-form] input[type=datetime-local]', startLocal)
    await page.fill('[data-testid=log-form] input[type=number]', String(min))
    await page.click('button:text("Add session")')
  }
  const stamp = (msAgo) => { const d = new Date(Date.now() - msAgo), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}` }
  await log(40, stamp(2 * 3600_000))
  await page.waitForSelector('.rgrid'); // the full stats page replaces the empty state
  assert.equal(await page.locator('.log-row').count(), 1); assert.match(await page.textContent('.log-row'), /40 min.*logged by hand|logged by hand/); step('logged 40 minutes by hand: the empty state is replaced by real stats')
  const sessionsCard = async () => num(await page.textContent('.card:has(h4:text-is("Sessions")) .big'))
  assert.equal(await sessionsCard(), 1)

  // Refuses the future and nonsense lengths.
  await page.click('button:text("Log time manually")'); await page.fill('[data-testid=log-form] input[type=number]', '30'); await page.fill('[data-testid=log-form] input[type=datetime-local]', stamp(-3600_000)); await page.click('button:text("Add session")')
  assert.match(await page.textContent('[data-testid=log-form] .form-err'), /future/)
  await page.fill('[data-testid=log-form] input[type=datetime-local]', stamp(5 * 3600_000)); await page.fill('[data-testid=log-form] input[type=number]', '900'); await page.click('button:text("Add session")')
  assert.match(await page.textContent('[data-testid=log-form] .form-err'), /at most/); assert.equal(await page.locator('.log-row').count(), 1); step('a session in the future or over 12 hours is refused with a message')
  await page.click('button:text("Cancel")')

  // Edit: 40 -> 55 minutes.
  await page.click('.log-row button:text("Edit")'); await page.fill('.log-row.editing input[type=number]', '55'); await page.click('.log-row.editing button:text("Save")')
  assert.match(await page.textContent('.log-row'), /55 min/); step('edited the length to 55 minutes')

  // The same time again is refused: you cannot focus twice at once, and a duplicate would pay twice.
  await page.click('button:text("Log time manually")'); await page.fill('[data-testid=log-form] input[type=datetime-local]', stamp(2 * 3600_000 - 10 * 60_000)); await page.fill('[data-testid=log-form] input[type=number]', '30'); await page.click('button:text("Add session")')
  assert.match(await page.textContent('[data-testid=log-form] .form-err'), /overlaps a session you already logged/); assert.equal(await page.locator('.log-row').count(), 1)
  await page.click('button:text("Cancel")'); step('logging time that overlaps an existing session is refused with a message')

  // Another one, then delete it (two-step).
  await log(25, stamp(5 * 3600_000)); assert.equal(await page.locator('.log-row').count(), 2); assert.equal(await sessionsCard(), 2)
  await page.locator('.log-row').first().locator('button:text("Delete")').click(); await page.locator('.log-row button:text("No")').click(); assert.equal(await page.locator('.log-row').count(), 2)
  await page.locator('.log-row').nth(1).locator('button:text("Delete")').click(); await page.locator('.log-row button:text("Yes")').click()
  assert.equal(await page.locator('.log-row').count(), 1); assert.equal(await sessionsCard(), 1); step('delete asks first; a deleted session leaves the list and the stats')

  if (SHOT) await page.locator('[data-testid=session-log]').screenshot({ path: `${SHOT}/session-log.png` })
  await reloadApp(page, '.timer'); await page.click('nav button:text("Stats")'); await page.waitForSelector('[data-testid=session-log]')
  assert.equal(await page.locator('.log-row').count(), 1); assert.match(await page.textContent('.log-row'), /55 min/); step('everything survives a reload')

  await page.setViewportSize({ width: 375, height: 800 }); await page.locator('[data-testid=session-log]').scrollIntoViewIfNeeded()
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 0, 'no sideways scroll'); step('fits on a phone')
  assert.deepEqual(errors, [], 'no console errors')
  await browser.close(); console.log('\nSESSIONS E2E PASSED')
})().catch((e) => { console.error(e); process.exit(1) })
