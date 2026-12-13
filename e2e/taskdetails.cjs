// Notes and sub-tasks on a task, in a real browser.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const BASE = process.env.BASE_URL || 'http://localhost:8787'
const SHOT = process.env.SHOT_DIR
const step = (n) => console.log('✓', n)
// The row counter re-renders a tick after the list does, so wait for the text instead of reading it instantly.
const progress = async (page, re) => { await page.waitForFunction((src) => new RegExp(src).test(document.querySelector('[data-testid=sub-progress]')?.textContent ?? ''), re.source, { timeout: 5000 }) }
// Saves to IndexedDB are async: give the last change a moment to land before the page goes away (slow CI machines need it).
const reloadApp = async (page, sel) => { await page.waitForTimeout(600); await page.reload(); await page.waitForSelector(sel, { timeout: 15000 }) } // no retry: a reload that does not render is a bug (it once hid the blank-page hydration race)

;(async () => {
  const browser = await chromium.launch()
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage(); const errors = []
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.goto(BASE); await page.waitForSelector('.timer')
  await page.fill('#quick-add', 'Plan the trip'); await page.press('#quick-add', 'Enter')
  assert.equal(await page.locator('[data-testid=sub-progress]').count(), 0)

  await page.click('button[aria-label^="Show details for Plan the trip"]'); await page.waitForSelector('[data-testid=task-details]')
  for (const t of ['Book flights', 'Reserve hotel', 'Pack bag']) { await page.fill('input[aria-label="New sub-task"]', t); await page.press('input[aria-label="New sub-task"]', 'Enter') }
  assert.equal(await page.locator('.subtasks li').count(), 3); await progress(page, /0\/3/)
  await page.check('input[aria-label="Done: Book flights"]'); await progress(page, /1\/3/); step('three sub-tasks added; ticking one shows 1/3 on the task row')

  await page.fill('.notes textarea', 'Passport expires in June, check visa rules.'); await page.click('.sub-add input') // leaving the box saves
  assert.equal(await page.locator('.task .due[title="Has notes"]').count(), 1); step('notes save when you leave the box and show a 📝 on the row')

  await page.fill('input[aria-label="New sub-task"]', '   '); await page.press('input[aria-label="New sub-task"]', 'Enter'); assert.equal(await page.locator('.subtasks li').count(), 3)
  await page.click('button[aria-label="Remove Pack bag"]'); assert.equal(await page.locator('.subtasks li').count(), 2); await progress(page, /1\/2/); step('blank items are ignored; removing one updates the count')
  if (SHOT) await page.locator('.task').first().screenshot({ path: `${SHOT}/task-details.png` })

  await reloadApp(page, '.timer')
  await progress(page, /1\/2/)
  await page.click('button[aria-label^="Show details for Plan the trip"]')
  assert.equal(await page.inputValue('.notes textarea'), 'Passport expires in June, check visa rules.'); assert.equal(await page.isChecked('input[aria-label="Done: Book flights"]'), true); step('everything survives a reload')

  await page.setViewportSize({ width: 375, height: 800 })
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 0, 'no sideways scroll'); step('fits on a phone')
  assert.deepEqual(errors, [], 'no console errors')
  await browser.close(); console.log('\nTASK DETAILS E2E PASSED')
})().catch((e) => { console.error(e); process.exit(1) })
