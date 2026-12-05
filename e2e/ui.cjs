// Behaviour of the redesigned UI in a real browser: keyboard shortcuts, one-line quick add, theme, the
// session-complete celebration, and no horizontal scrolling on a phone.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const BASE = process.env.BASE_URL || 'http://localhost:8787'
const step = (n) => console.log('✓', n)

;(async () => {
  const browser = await chromium.launch()
  const ctx = await browser.newContext({ viewport: { width: 1180, height: 820 } })
  const page = await ctx.newPage(); const errors = []
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.clock.install() // fake clock: lets us "wait" 25 minutes instantly
  await page.goto(BASE); await page.waitForSelector('.timer')
  const running = async () => page.isVisible('button:text("Pause")')

  // ---- keyboard ----
  await page.keyboard.press('Space'); assert.equal(await running(), true)
  await page.keyboard.press('Space'); assert.equal(await running(), false); assert.ok(await page.isVisible('button:text("Resume")'))
  step('Space starts and pauses the timer')
  await page.keyboard.press('n')
  await page.clock.runFor(50) // the app focuses the input in a setTimeout(0), which the fake clock holds back until it advances
  assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), 'quick-add')
  step('N jumps to the task input')
  await page.keyboard.type('n a b') // typing in the field must not trigger shortcuts
  assert.equal(await running(), false); assert.equal(await page.inputValue('#quick-add'), 'n a b')
  step('shortcuts are ignored while typing')
  await page.fill('#quick-add', '')

  // ---- quick add ----
  await page.fill('#quick-add', 'Plan retro !high @tomorrow ~3 *weekly')
  const chips = await page.$$eval('.chips-preview .pill', (e) => e.map((x) => x.textContent))
  assert.deepEqual(chips, ['High priority', 'Tomorrow', '3 🍅', 'Repeats weekly'])
  step('typing shortcuts shows a live preview of what will be saved')
  await page.keyboard.press('Enter')
  const row = page.locator('li.task', { hasText: 'Plan retro' })
  await row.waitFor()
  assert.equal(await row.locator('.title').textContent(), 'Plan retro', 'shortcuts are removed from the title')
  const meta = await row.locator('.meta').textContent()
  assert.match(meta, /High/); assert.match(meta, /Tomorrow/); assert.match(meta, /weekly/); assert.match(meta, /0\/3/)
  assert.equal(await page.inputValue('#quick-add'), '')
  step('Enter saves the task with priority, due date, repeat and estimate, and clears the field')

  await page.fill('#quick-add', '!high @today'); assert.equal(await page.isDisabled('form.quick button.primary'), true)
  step('a task with no title cannot be added'); await page.fill('#quick-add', '')

  // ---- theme ----
  await page.click('nav button:text("Settings")')
  const theme = () => page.locator('.setting:has-text("Theme") select')
  await theme().selectOption('dark'); assert.equal(await page.getAttribute('html', 'data-theme'), 'dark')
  const darkBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  await page.reload(); await page.waitForSelector('.timer')
  assert.equal(await page.getAttribute('html', 'data-theme'), 'dark'); assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), darkBg)
  await page.click('nav button:text("Settings")'); await theme().selectOption('light')
  assert.notEqual(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), darkBg)
  await theme().selectOption('system'); assert.equal(await page.getAttribute('html', 'data-theme'), null)
  step('theme switch changes colours, survives a reload, and "match my device" removes the override')

  // ---- celebration ----
  await page.click('nav button:text("Tasks")')
  assert.equal(await page.isVisible('.toast'), false)
  await page.click('button:text("Reset")'); await page.click('button:text("Start")')
  await page.clock.runFor(25 * 60_000 + 1000)
  await page.waitForSelector('.toast')
  assert.match(await page.textContent('.toast'), /Session complete/); assert.match(await page.textContent('.toast'), /25 min focused · 1 today/)
  assert.ok((await page.$$('.confetti span')).length > 0)
  assert.match(await page.textContent('.timer .mode'), /Short break/)
  step('finishing a session shows the celebration with confetti, and moves on to the break')
  await page.clock.runFor(5000); assert.equal(await page.isVisible('.toast'), false)
  step('the toast goes away by itself')

  // ---- phone ----
  await page.setViewportSize({ width: 390, height: 844 })
  await page.fill('#quick-add', 'An unreasonably long task title that goes on and on to test how the layout copes with it !high @tomorrow ~5 *daily'); await page.keyboard.press('Enter')
  await page.waitForTimeout(200)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'no horizontal scrolling on a phone')
  assert.equal(await page.isVisible('.tabs'), true)
  step('on a phone a very long title does not cause sideways scrolling')

  assert.deepEqual(errors, [], 'console/page errors: ' + JSON.stringify(errors))
  await browser.close(); console.log('\nUI E2E PASSED')
})().catch((e) => { console.error('\nUI E2E FAILED:', e.message); process.exit(1) })
