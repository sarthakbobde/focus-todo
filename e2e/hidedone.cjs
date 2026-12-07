// Finished tasks are hidden unless you ask for them.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const BASE = process.env.BASE_URL || 'http://localhost:8787'
const step = (n) => console.log('✓', n)
;(async () => {
  const browser = await chromium.launch()
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage(); const errors = []
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.goto(BASE); await page.waitForSelector('#quick-add')
  for (const t of ['Alpha', 'Beta']) { await page.fill('#quick-add', t); await page.press('#quick-add', 'Enter') }
  assert.equal(await page.locator('li.task').count(), 2); assert.equal(await page.locator('.show-done .badge').count(), 0)
  await page.click('li.task:has-text("Alpha") input[type=checkbox]')
  await page.waitForFunction(() => document.querySelectorAll('li.task').length === 1)
  assert.equal(await page.locator('li.task:has-text("Alpha")').count(), 0); assert.equal(await page.textContent('.show-done .badge'), '1'); step('a finished task leaves the list and the toggle counts it')
  await page.check('.show-done input'); await page.waitForSelector('li.task:has-text("Alpha")')
  assert.equal(await page.locator('li.task').count(), 2); assert.ok(await page.locator('li.task.completed:has-text("Alpha")').count()); step('"Show completed" brings it back, struck through')
  await page.waitForTimeout(500); await page.reload(); await page.waitForSelector('#quick-add')
  assert.equal(await page.locator('li.task').count(), 2); assert.ok(await page.isChecked('.show-done input')); step('the choice is remembered')
  await page.uncheck('.show-done input'); await page.click('li.task:has-text("Beta") input[type=checkbox]')
  await page.waitForSelector('.empty-state'); assert.match(await page.textContent('.empty-state'), /All done here/); assert.ok(await page.isVisible('.empty-state button:text("Show 2 completed tasks")')); step('with everything done the empty state says so and offers to show them')
  await page.fill('#quick-add', 'Pay rent #in'); await page.click('[role=option]:has-text("#Inbox")')
  assert.equal(await page.inputValue('#quick-add'), 'Pay rent #Inbox '); step('typing #in offers Inbox as a clickable completion')
  // A repeating task you have done for today rests until its next day: out of "All", still under Tomorrow.
  await page.fill('#quick-add', 'Stretch @today *daily'); await page.press('#quick-add', 'Enter'); await page.waitForSelector('li.task:has-text("Stretch")')
  await page.click('li.task:has-text("Stretch") input[type=checkbox]'); await page.locator('li.task:has-text("Stretch")').waitFor({ state: 'detached' })
  assert.equal(await page.locator('li.task:has-text("Stretch")').count(), 0); assert.match(await page.textContent('[data-testid=resting-note]'), /1 repeating task is done for today/)
  await page.click('[role=tab]:has-text("Tomorrow")'); assert.equal(await page.locator('li.task:has-text("Stretch")').count(), 1); step('a repeating task done for today is hidden from All and waits under Tomorrow')
  assert.deepEqual(errors, [], 'no console errors'); await browser.close(); console.log('\nHIDE DONE E2E PASSED')
})().catch((e) => { console.error(e); process.exit(1) })
