// Sample data in a real browser: one click fills the app, one click removes it, and it is never sent to the server.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const BASE = process.env.BASE_URL || 'http://localhost:8787'
const step = (n) => console.log('✓', n)
const num = (t) => Number(String(t).replace(/[^\d]/g, ''))
// Saves to IndexedDB are async: give the last change a moment to land before the page goes away (slow CI machines need it).
const reloadApp = async (page, sel) => { await page.waitForTimeout(600); await page.reload(); await page.waitForSelector(sel, { timeout: 15000 }) } // no retry: a reload that does not render is a bug (it once hid the blank-page hydration race)

;(async () => {
  const browser = await chromium.launch()
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage(); const errors = [], posts = []
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('request', (r) => { if (r.method() === 'POST') posts.push(r.url()) })
  await page.goto(BASE); await page.waitForSelector('.timer')
  assert.equal(num(await page.textContent('.chip-gold b')), 0)
  await page.click('nav button:text("Settings")'); await page.waitForSelector('[data-testid=demo-panel]')
  assert.match(await page.textContent('[data-testid=demo-panel]'), /never synced/)
  await page.click('button:text("Load sample data")'); await page.waitForSelector('button:text("Remove sample data")')
  assert.match(await page.textContent('[data-testid=demo-panel] .hint'), /Sample data is loaded: \d+ sessions/)
  assert.ok(num(await page.textContent('.chip-gold b')) > 500, 'gold from the history'); step('one click loads 60 days; the header shows gold and level from it')

  await page.click('nav button:text("Stats")'); await page.waitForSelector('.rgrid')
  assert.ok(num(await page.textContent('.card:has(h4:text-is("Sessions")) .big')) > 20); step('Stats is full of data')
  await page.click('nav button:text("Hero")'); await page.waitForSelector('[data-testid=battle]'); assert.match(await page.textContent('[data-testid=battle]'), /won|lost/i); step('the Hero tab has a battle record')
  await page.click('nav button:text("Tasks")'); assert.ok(await page.locator('.task').count() >= 5); step('and there are tasks to look at')

  // Buying with sample-data gold must not outlive the sample data (it used to leave you with 0 gold forever).
  await page.click('nav button:text("Hero")'); await page.waitForSelector('[data-testid=army]'); await page.click('[data-unit=squire] button.primary')
  assert.match(await page.textContent('[data-testid=army] .forest-head'), /1\s*\/ 10 units/); step('bought a squire with sample-data gold')

  await reloadApp(page, '.timer'); await page.click('nav button:text("Settings")'); await page.waitForSelector('button:text("Remove sample data")'); step('sample data survives a reload')
  await page.click('button:text("Remove sample data")'); await page.waitForSelector('button:text("Load sample data")')
  assert.equal(num(await page.textContent('.chip-gold b')), 0); await page.click('nav button:text("Tasks")'); assert.equal(await page.locator('.task').count(), 0)
  await page.click('nav button:text("Stats")'); assert.ok(await page.isVisible('.empty-hero')); step('one click removes it all and the app is empty again')
  await page.click('nav button:text("Hero")'); await page.waitForSelector('[data-testid=army]'); assert.match(await page.textContent('[data-testid=army] .forest-head'), /0\s*\/ 10 units/)
  assert.match(await page.textContent('[data-testid=gold-ledger]'), /earned 0 · spent 0/); assert.equal(await page.locator('[data-testid=refund-note]').count(), 0); step('the squire bought with it is gone too, and the gold ledger is back to zero')
  assert.deepEqual(posts.filter((u) => /\/sync/.test(u)), [], 'nothing was sent to the server'); step('no sync requests were made')
  assert.deepEqual(errors, [], 'no console errors')
  await browser.close(); console.log('\nDEMO E2E PASSED')
})().catch((e) => { console.error(e); process.exit(1) })
