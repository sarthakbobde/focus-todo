// The army in a real browser: recruit units with gold, see them in the panel and the battle, caps, persistence, phone layout.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const BASE = process.env.BASE_URL || 'http://localhost:8787'
const SHOT = process.env.SHOT_DIR
// A reload can occasionally hang while the service worker swaps; one retry keeps the suite from flaking.
// Saves to IndexedDB are async: give the last change a moment to land before the page goes away (slow CI machines need it).
const reloadApp = async (page, sel) => { await page.waitForTimeout(600); await page.reload(); await page.waitForSelector(sel, { timeout: 15000 }) } // no retry: a reload that does not render is a bug (it once hid the blank-page hydration race)
const step = (n) => console.log('✓', n)
const num = (t) => Number(String(t).replace(/[^\d]/g, ''))

// 40 days with a single 25-minute session: 1,000 gold, and no battle is won (one session never beats an enemy), so no loot.
const seed = () => {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone, DAY = 86400000, sod = new Date(); sod.setHours(0, 0, 0, 0)
  const sessions = []
  for (let d = 40; d >= 1; d--) { const t = sod.getTime() - d * DAY + 9 * 3600000; sessions.push({ id: `s${d}`, taskId: null, startedAt: t, durationMs: 25 * 60000, status: 'completed', updatedAt: t }) }
  localStorage.setItem('focus-todo-v1', JSON.stringify({ version: 5, state: { projects: [{ id: 'inbox', name: 'Inbox', updatedAt: 0 }], tasks: [], sessions, unlocks: [], goals: [],
    settings: { focusMin: 25, shortMin: 5, longMin: 15, longEvery: 4, autoStartNext: false, alarm: true, noise: 'off', accent: 'default', alarmSound: 'beep', treeSet: 'default', timeZone: tz },
    activeTaskId: null, mode: 'focus', status: 'idle', endsAt: null, remainingMs: 1500000, resumedAt: null, startedAt: null, focusCount: 0, timerUpdatedAt: 0, prefsUpdatedAt: 0, cursor: 0, dirty: {} } }))
}

;(async () => {
  const browser = await chromium.launch()
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 }, colorScheme: 'light' })
  const page = await ctx.newPage(); const errors = []
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.addInitScript(seed); await page.goto(BASE); await page.waitForSelector('.timer')
  const gold = async () => num(await page.textContent('.chip-gold b'))
  const ROAD = 100 + 200 + 300 + 400 + 500 // Long Road bounties for 1,000 min: Woods … Dunes of Delay
  const extra = (await gold()) - 1000; assert.ok(extra - ROAD >= 0 && (extra - ROAD) % 40 === 0, `quest bonus ${extra}`) // weekly-challenge wins depend on the calendar

  await page.click('nav button:text("Hero")'); await page.waitForSelector('[data-testid=army]')
  assert.match(await page.textContent('[data-testid=army] .forest-head'), /0\s*\/ 10 units/); assert.match(await page.textContent('[data-testid=army]'), /No one has joined you yet/)
  assert.equal(await page.locator('[data-unit]').count(), 4)
  for (const u of ['squire', 'archer', 'knight', 'mage']) assert.ok(await page.locator(`[data-unit=${u}] .unit-art rect`).count() > 20, `${u} is drawn as pixel art`)
  step('the army starts empty; four unit types are shown, each drawn as pixel art')

  // Recruit four squires (100 each), then a mage (450).
  for (let i = 1; i <= 4; i++) {
    await page.click('[data-unit=squire] button.primary')
    assert.equal(await gold(), 1000 - i * 100 + extra)
    assert.match(await page.textContent('[data-unit=squire] .shop-name'), new RegExp(`${i}/4`))
  }
  assert.equal(await page.isDisabled('[data-unit=squire] button'), true); assert.match(await page.textContent('[data-unit=squire] .shop-actions'), /Maxed/)
  await page.click('[data-unit=mage] button.primary'); assert.equal(await gold(), 150 + extra)
  assert.match(await page.textContent('[data-testid=army] .forest-head'), /5\s*\/ 10 units.*\+16%/)
  assert.equal(await page.locator('[data-testid=army] .warband .unit-art').count(), 5); step('recruited 4 squires and a mage: 5 units, +16% damage, 1,000 → 150 gold')

  // You cannot afford the next one: the button is locked and says how much gold is missing.
  const short = 160 - (150 + extra) // weekly-challenge bonuses may already cover it
  if (short > 0) { assert.equal(await page.isDisabled('[data-unit=archer] button.primary'), true); assert.match(await page.textContent('[data-unit=archer]'), new RegExp(`${short} gold to go`)) }
  else assert.equal(await page.isDisabled('[data-unit=archer] button.primary'), false)
  step('an archer (160) is locked with the missing gold shown, or affordable if quest bonuses cover it')

  // The battle shows the army.
  assert.match(await page.textContent('[data-testid=battle] .battle-army'), /\+16% from your army/)
  assert.equal(await page.locator('[data-testid=battle] .battle-army .unit-art').count(), 5); step("the army appears in today's battle with its +16%")

  if (SHOT) { await page.locator('[data-testid=army]').screenshot({ path: `${SHOT}/army-panel.png` }); await page.locator('[data-testid=battle]').screenshot({ path: `${SHOT}/army-battle.png` }) }

  await reloadApp(page, '.timer'); await page.click('nav button:text("Hero")'); await page.waitForSelector('[data-testid=army]')
  assert.match(await page.textContent('[data-testid=army] .forest-head'), /5\s*\/ 10 units/); assert.equal(await gold(), 150 + extra); step('the army and the gold balance survive a reload')

  await page.setViewportSize({ width: 375, height: 800 }); await page.waitForSelector('[data-testid=army]')
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 0, 'no sideways scroll')
  await page.locator('[data-testid=army]').scrollIntoViewIfNeeded(); if (SHOT) await page.locator('[data-testid=army]').screenshot({ path: `${SHOT}/army-phone.png` })
  step('the army fits on a phone with no sideways scrolling')

  assert.deepEqual(errors, [], 'no console errors')
  await browser.close(); console.log('\nARMY E2E PASSED')
})().catch((e) => { console.error(e); process.exit(1) })
