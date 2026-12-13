// The hero (gear, gold, stats) in a real browser: buy and equip gear, see the avatar and stats change, survive a reload.
// The seed deliberately has NO weapon/shield/armor/costume settings, like data saved before gear existed.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const BASE = process.env.BASE_URL || 'http://localhost:8787'
const SHOT = process.env.SHOT_DIR
// A reload can occasionally hang while the service worker swaps; one retry keeps the suite from flaking.
// Saves to IndexedDB are async: give the last change a moment to land before the page goes away (slow CI machines need it).
const reloadApp = async (page, sel) => { await page.waitForTimeout(600); await page.reload(); await page.waitForSelector(sel, { timeout: 15000 }) } // no retry: a reload that does not render is a bug (it once hid the blank-page hydration race)
const step = (n) => console.log('✓', n)

const seed = () => {
  const now = Date.now(), DAY = 86400000, tz = Intl.DateTimeFormat().resolvedOptions().timeZone
  const sessions = []
  for (let d = 60; d >= 1; d--) { const t = new Date(now - d * DAY); t.setHours(9, 0, 0, 0); sessions.push({ id: `s${d}`, taskId: null, startedAt: t.getTime(), durationMs: 25 * 60000, status: 'completed', updatedAt: t.getTime() }) }
  localStorage.setItem('focus-todo-v1', JSON.stringify({ version: 5, state: { projects: [{ id: 'inbox', name: 'Inbox', updatedAt: 0 }], tasks: [], sessions, unlocks: [], goals: [],
    settings: { focusMin: 25, shortMin: 5, longMin: 15, longEvery: 4, autoStartNext: false, alarm: true, noise: 'off', accent: 'default', alarmSound: 'beep', treeSet: 'default', timeZone: tz },
    activeTaskId: null, mode: 'focus', status: 'idle', endsAt: null, remainingMs: 1500000, resumedAt: null, startedAt: null, focusCount: 0, timerUpdatedAt: 0, prefsUpdatedAt: 0, cursor: 0, dirty: {} } }))
}
const num = (t) => Number(String(t).replace(/[^\d]/g, ''))

;(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] })
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 }, colorScheme: 'light' })
  const page = await ctx.newPage(); const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && !/GL Driver Message|GPU stall|ReadPixels/.test(m.text()) && errors.push(m.text()))
  await page.addInitScript(seed); await page.goto(BASE); await page.waitForSelector('.timer')

  // 60 days x 25 min = 1500 gold. The header shows it everywhere.
  const gold = async () => num(await page.textContent('.chip-gold b'))
  // Weekly-challenge wins pay a bonus that depends on the calendar, so the baseline is 1,500 plus whatever those were worth (a multiple of 40).
  const ROAD = 100 + 200 + 300 + 400 + 500 + 650 // Long Road bounties for 1,500 min: Woods … Emberfall Rift
  const extra = (await gold()) - 1500; assert.ok(extra - ROAD >= 0 && (extra - ROAD) % 40 === 0, `quest bonus ${extra}`)
  const fmt = (n) => n.toLocaleString('en-US')
  step('the header shows 1,500 gold earned from the focus history (old saved data upgrades cleanly)')

  await page.click('nav button:text("Hero")'); await page.waitForSelector('[data-testid=hero]')
  const stat = async (id) => num(await page.textContent(`[data-stat=${id}] b`))
  assert.deepEqual([await stat('strength'), await stat('focus'), await stat('resolve')], [26 + 6, 1 + 4, 61 + 5])
  step('stats come from history: Strength 26 (25 focused hours), Focus 1, Resolve 61 (a 60-day streak), plus 6 Long Road relics (+6/+4/+5)')
  assert.match(await page.getAttribute('.hero-avatar', 'aria-label'), /Wooden sword, Wooden shield, Cloth tunic/)

  // Buy and equip an iron sword (150 gold).
  await page.click('[data-testid=hero] [role=tab]:text("Weapons")')
  await page.click('[data-item=weapon-iron] button.primary')
  assert.equal(await gold(), 1350 + extra); assert.equal(await page.textContent('.gold-balance b'), `🪙 ${fmt(1350 + extra)}`)
  assert.match(await page.getAttribute('.hero-avatar', 'aria-label'), /Iron sword/)
  assert.equal(await stat('strength'), 28 + 6); assert.match(await page.textContent('[data-stat=strength] .stat-bonus'), /\+2 gear/)
  assert.equal(await page.isDisabled('[data-item=weapon-iron] button'), true) // "Equipped ✓"
  step('buying the iron sword costs 150 gold, equips it, redraws the hero and adds +2 Strength')

  // Armor and a crown are shown on the avatar; a piece you cannot afford is locked and says how much is missing.
  await page.click('[data-testid=hero] [role=tab]:text("Armor")'); await page.click('[data-item=armor-leather] button.primary')
  await page.click('[data-testid=hero] [role=tab]:text("Costumes")'); await page.click('[data-item=costume-crown] button.primary')
  assert.match(await page.getAttribute('.hero-avatar', 'aria-label'), /Leather armor.*Crown/)
  assert.equal(await gold(), 1350 - 200 - 800 + extra)
  // the Long Road bounties (2,150 gold for 1,500 min) pay for the 1,500 gold dragon shield...
  await page.click('[data-testid=hero] [role=tab]:text("Shields")'); await page.click('[data-item=shield-dragon] button.primary')
  assert.equal(await gold(), 1350 - 200 - 800 - 1500 + extra)
  // ...but not for the 1,600 gold dragon armor as well: that one is locked and says how much is missing
  await page.click('[data-testid=hero] [role=tab]:text("Armor")')
  assert.equal(await page.isDisabled('[data-item=armor-dragon] button'), true)
  assert.match(await page.textContent('[data-item=armor-dragon]'), /gold to go/)
  step('armor, a crown and the dragon shield (paid by the journey bounties) show on the hero; the dragon armor stays locked and shows the gold still needed')

  // Switching back to the starter sword is free and removes the bonus.
  await page.click('[data-testid=hero] [role=tab]:text("Weapons")'); await page.click('[data-item=weapon-wooden] button')
  assert.match(await page.getAttribute('.hero-avatar', 'aria-label'), /Wooden sword/); assert.equal(await gold(), 350 - 1500 + extra)
  await page.click('[data-item=weapon-iron] button') // owned: re-equip, no charge
  assert.equal(await gold(), 350 - 1500 + extra); step('owned gear can be swapped freely at no cost')

  // Stances: free, cosmetic, remembered.
  assert.equal(await page.getAttribute('.hero-avatar', 'data-stance'), 'ready')
  const before = await page.innerHTML('.hero-avatar')
  if (!(await page.isVisible('[data-testid=look-pop]'))) await page.click('[data-testid=look-toggle]')
  await page.click('.stance-pick button:text("Attack")')
  assert.equal(await page.getAttribute('.hero-avatar', 'data-stance'), 'attack'); assert.notEqual(await page.innerHTML('.hero-avatar'), before)
  assert.match(await page.getAttribute('.hero-avatar', 'aria-label'), /attack stance/); assert.equal(await gold(), 350 - 1500 + extra)
  assert.equal(await page.getAttribute('.stance-pick button:text("Attack")', 'aria-pressed'), 'true')
  step('the stance picker re-poses the hero for free')
  if (SHOT) { await page.screenshot({ path: `${SHOT}/hero-desktop.png`, fullPage: false }); await page.locator('[data-testid=hero]').screenshot({ path: `${SHOT}/hero-panel.png` }) }

  // Everything survives a reload (IndexedDB).
  await reloadApp(page, '.timer'); await page.click('nav button:text("Hero")'); await page.waitForSelector('[data-testid=hero]')
  assert.match(await page.getAttribute('.hero-avatar', 'aria-label'), /Iron sword.*Leather armor.*Crown/); assert.equal(await gold(), 350 - 1500 + extra)
  assert.equal(await page.getAttribute('.hero-avatar', 'data-stance'), 'attack')
  step('purchases, equipped gear and the chosen stance survive a reload')

  // Phone: no sideways scroll, avatar and stats still fit.
  await page.setViewportSize({ width: 375, height: 800 })
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  assert.ok(over <= 0, `no horizontal scroll on a phone (overflow ${over}px)`)
  await page.locator('[data-testid=hero]').scrollIntoViewIfNeeded()
  if (SHOT) await page.locator('[data-testid=hero]').screenshot({ path: `${SHOT}/hero-phone.png` })
  step('the hero fits on a phone with no sideways scrolling')

  // Faces: free, cosmetic, remembered. The default is a calm one.
  await page.click('[data-testid=look-toggle]'); assert.equal(await page.locator('[data-testid=face-pick] button.on').textContent(), 'Calm')
  const calm = await page.innerHTML('.hero-avatar'); await page.click('[data-testid=face-pick] button:text("Fierce")')
  assert.equal(await page.locator('[data-testid=face-pick] button.on').textContent(), 'Fierce'); assert.notEqual(await page.innerHTML('.hero-avatar'), calm)
  step('the hero starts with a calm face and you can pick another (Fierce changes the drawing)')
  assert.deepEqual(errors, [], 'no console errors')
  await browser.close(); console.log('\nHERO E2E PASSED')
})().catch((e) => { console.error(e); process.exit(1) })
