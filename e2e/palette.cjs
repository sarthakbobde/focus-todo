// The command palette in a real browser: open with Ctrl+K, search, move with the arrows, run things, close and restore focus.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const BASE = process.env.BASE_URL || 'http://localhost:8787'
const SHOT = process.env.SHOT_DIR
const step = (n) => console.log('✓', n)

;(async () => {
  const browser = await chromium.launch()
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage(); const errors = []
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.goto(BASE); await page.waitForSelector('.timer')
  for (const t of ['Write the quarterly report', 'Review pull requests']) { await page.fill('#quick-add', t); await page.press('#quick-add', 'Enter') }
  await page.click('nav button:text("Tasks")')
  const open = async () => { await page.keyboard.press('Control+k'); await page.waitForSelector('[data-testid=palette]') }
  const opt = () => page.locator('[data-testid=palette] [role=option]')

  await open(); assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('role')), 'combobox'); assert.ok(await opt().count() >= 5)
  if (SHOT) await page.screenshot({ path: `${SHOT}/palette.png` })
  await page.keyboard.press('Escape'); assert.equal(await page.locator('[data-testid=palette]').count(), 0); step('Ctrl+K opens it with the search box focused; Esc closes it')
  await page.click('.palette-btn'); await page.waitForSelector('[data-testid=palette]'); await page.keyboard.press('Control+k'); assert.equal(await page.locator('[data-testid=palette]').count(), 0); step('the header button opens it, and Ctrl+K toggles it')

  await open(); await page.keyboard.type('quart'); assert.match(await opt().first().textContent(), /Focus on: Write the quarterly report/); assert.equal(await opt().first().getAttribute('aria-selected'), 'true')
  await page.keyboard.press('Enter'); assert.equal(await page.locator('[data-testid=palette]').count(), 0)
  assert.equal(await page.locator('.task.active .title').textContent(), 'Write the quarterly report'); step('typing a few letters finds a task; Enter makes it the active task')

  await open(); await page.keyboard.type('hero'); assert.match(await opt().first().textContent(), /Go to Hero/); await page.keyboard.press('Enter')
  await page.waitForSelector('[data-testid=battle]'); step('"Go to Hero" switches tab')

  await open(); await page.keyboard.type('dark'); const before = await page.evaluate(() => document.documentElement.getAttribute('data-theme') ?? 'system'); await page.keyboard.press('Enter')
  assert.notEqual(await page.evaluate(() => document.documentElement.getAttribute('data-theme') ?? 'system'), before); step('"Switch to dark theme" flips the theme')

  await open(); await page.keyboard.press('ArrowDown'); assert.equal(await opt().nth(1).getAttribute('aria-selected'), 'true'); await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowUp')
  assert.equal(await opt().last().getAttribute('aria-selected'), 'true'); step('arrow keys move through the list and wrap around')
  await page.keyboard.type('zzzzqqq'); assert.match(await page.textContent('[data-testid=palette]'), /Nothing matches/); await page.keyboard.press('Escape')

  await open(); await page.keyboard.type('start'); await page.keyboard.press('Enter'); await page.waitForSelector('button:text("Pause")'); step('"Start the timer" starts it')
  await open(); assert.match(await opt().first().textContent(), /Pause the timer/); await page.keyboard.press('Enter'); await page.waitForSelector('button:text("Resume"), button:text("Start")'); step('and the same entry becomes "Pause the timer"')

  await open(); await page.keyboard.type('new task'); await page.keyboard.press('Enter'); await page.waitForFunction(() => document.activeElement?.id === 'quick-add'); step('"New task" focuses the task box')
  await page.fill('#quick-add', ''); await page.click('nav button:text("Settings")'); await open(); await page.mouse.click(5, 5); assert.equal(await page.locator('[data-testid=palette]').count(), 0); step('clicking outside closes it')

  await page.setViewportSize({ width: 375, height: 700 }); await open();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 0, 'no sideways scroll'); const box = await page.locator('[data-testid=palette]').boundingBox(); assert.ok(box.x >= 0 && box.x + box.width <= 375); step('fits on a phone')
  assert.deepEqual(errors, [], 'no console errors')
  await browser.close(); console.log('\nPALETTE E2E PASSED')
})().catch((e) => { console.error(e); process.exit(1) })
