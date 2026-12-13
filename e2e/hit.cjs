// The enemy reacts when you finish a session: it flashes and shakes, a slash and the damage number appear, its HP drains,
// and it lies down when beaten. Uses a fake clock so a 25-minute session takes no time.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const BASE = process.env.BASE_URL || 'http://localhost:8787'
const SHOT = process.env.SHOT_DIR
// A reload can occasionally hang while the service worker swaps; one retry keeps the suite from flaking.
// Saves to IndexedDB are async: give the last change a moment to land before the page goes away (slow CI machines need it).
const reloadApp = async (page, sel) => { await page.waitForTimeout(600); await page.reload(); await page.waitForSelector(sel, { timeout: 15000 }) } // no retry: a reload that does not render is a bug (it once hid the blank-page hydration race)
const step = (n) => console.log('✓', n)
const hp = async (page) => Number((await page.textContent('[data-testid=battle-compact] [data-testid=enemy-hp] b')).replace(/\D/g, ''))

;(async () => {
  const browser = await chromium.launch()
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  const page = await ctx.newPage(); const errors = []
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.clock.install()
  await page.goto(BASE); await page.waitForSelector('[data-testid=battle-compact]')
  assert.equal(await page.locator('[data-testid=battle-compact] .enemy-art.hit').count(), 0); assert.equal(await page.locator('[data-testid=damage-float]').count(), 0)
  const before = await hp(page)

  await page.click('button:text("Start")'); await page.clock.runFor(25 * 60_000 + 1000)
  await page.waitForSelector('[data-testid=battle-compact] [data-testid=damage-float]')
  const dmg = Number((await page.textContent('[data-testid=battle-compact] [data-testid=damage-float]')).replace(/\D/g, ''))
  assert.ok(dmg >= 25, `damage number shown (${dmg})`)
  assert.equal(await page.locator('[data-testid=battle-compact] .enemy-art.hit').count(), 1); assert.equal(await page.locator('[data-testid=battle-compact] .slash').count(), 1)
  const drop = before - await hp(page) // a little more than the damage: the new streak day also raises Resolve, which trims enemy HP
  assert.ok(drop >= dmg && drop <= dmg + 3, `HP dropped by ${drop} for ${dmg} damage`); step(`the enemy shows "-${dmg}", flashes and is slashed, and its HP dropped (${drop})`)
  if (SHOT) await page.locator('[data-testid=battle-compact]').screenshot({ path: `${SHOT}/hit-compact.png` })

  await page.clock.runFor(2000)
  assert.equal(await page.locator('[data-testid=damage-float]').count(), 0); assert.equal(await page.locator('.enemy-art.hit').count(), 0); step('the effect clears itself after a moment')

  // It also shows on the Hero tab's big battle card, and a reload never replays an old hit.
  await page.click('nav button:text("Hero")'); await page.waitForSelector('[data-testid=battle]')
  assert.equal(await page.locator('[data-testid=battle] [data-testid=damage-float]').count(), 0)
  await reloadApp(page, '[data-testid=battle-compact]')
  assert.equal(await page.locator('[data-testid=damage-float]').count(), 0); step('nothing replays after a reload')

  assert.deepEqual(errors, [], 'no console errors')
  await browser.close(); console.log('\nHIT E2E PASSED')
})().catch((e) => { console.error(e); process.exit(1) })
