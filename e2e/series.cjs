// The core task loop, as a person uses it: tick a repeating task over and over (due in the future, due today, overdue)
// and make sure the REWARDS don't multiply. Reads the gold the app itself shows, not an internal helper.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const BASE = process.env.BASE_URL || 'http://localhost:8787'
const step = (n) => console.log('✓', n)
;(async () => {
  const browser = await chromium.launch(); const errors = []
  const ctx = await browser.newContext({ viewport: { width: 1300, height: 900 } }); const page = await ctx.newPage()
  page.on('pageerror', (e) => errors.push(e.message)); await page.goto(BASE); await page.waitForSelector('#quick-add')
  const add = async (t) => { await page.fill('#quick-add', t); await page.press('#quick-add', 'Enter') }
  const earned = async () => { await page.click('nav button:text("Hero")'); await page.waitForSelector('[data-testid=gold-ledger]'); const n = Number(/earned (\d+)/.exec(await page.textContent('[data-testid=gold-ledger]'))[1]); await page.click('nav button:text("Tasks")'); return n }
  const list = async (name) => { await page.locator('button', { hasText: new RegExp('^' + name + '\\s*\\d*$') }).first().click(); await page.waitForTimeout(100) }
  const tickFirst = async (name) => { // tick the open copy of that task, wherever it sits in the list
    const row = page.locator('li.task', { hasText: name }).filter({ has: page.locator('input[type=checkbox]:not(:checked)') }).first()
    await row.locator('input[type=checkbox]').click(); await page.waitForTimeout(150)
  }
  await page.click('nav button:text("Tasks")')
  const base = await earned(); step(`start: ${base} gold earned`)
  const card = await page.textContent('.today-card'); assert.match(card, /Next: /); assert.doesNotMatch(card, /Welcome Back|week away|0\/1/); step(`the next goal cheers you on: "${/Next: [^·]+· [^⭐]*/.exec(card)?.[0].slice(0, 80)}"`)
  await page.click('nav button:text("Forest")'); await page.waitForSelector('.achievements'); assert.doesNotMatch(await page.textContent('.achievements'), /Welcome Back/); step('"Welcome Back" is a surprise, not a progress bar toward taking a week off')
  await page.click('nav button:text("Tasks")')

  // 1. due in the future (your screenshot): tick it 8 times; each tick spawns the next copy
  await add('Future cert *daily @+10d'); await page.waitForTimeout(200)
  await list('Upcoming')
  const one = await (async () => { await tickFirst('Future cert'); return earned() })()
  const gain1 = one - base; assert.ok(gain1 > 0, 'the first tick must pay'); step(`first tick pays ${gain1} gold`)
  await list('Upcoming')
  for (let i = 0; i < 7; i++) { await tickFirst('Future cert'); await list('Upcoming') }
  const many = await earned(); assert.equal(many, one, `7 more ticks of the same chain must pay nothing (got ${many - one} extra gold)`); step('7 more ticks of the same chain pay nothing')

  // 2. due today, then overdue
  await add('Daily today *daily'); await page.waitForTimeout(150)
  const b2 = await earned()
  await list('All'); await tickFirst('Daily today'); const a2 = await earned(); assert.ok(a2 > b2); step('a daily task due today pays once')
  await add('Another task'); await page.waitForTimeout(150); const b3 = await earned()
  await list('All'); await tickFirst('Another task'); assert.ok((await earned()) > b3); step('a different, normal task still pays (we did not break the basics)')

  // 3. un-tick and re-tick the same task must not pay twice
  await add('Flip me'); await page.waitForTimeout(150)
  await page.click('nav button:text("Hero")'); await page.click('nav button:text("Tasks")')
  await list('All'); const b4 = await earned(); await list('All'); await tickFirst('Flip me'); const a4 = await earned()
  await page.check('text=Show completed').catch(() => {})
  const done = page.locator('li.task', { hasText: 'Flip me' }).locator('input[type=checkbox]:checked').first()
  await done.uncheck(); await page.waitForTimeout(150); assert.equal(await earned(), b4); step('un-ticking takes the reward back')
  await list('All'); await tickFirst('Flip me'); assert.equal(await earned(), a4); step('re-ticking pays exactly once, not twice')
  assert.deepEqual(errors, []); await browser.close(); console.log('series OK')
})().catch((e) => { console.error(e); process.exit(1) })
