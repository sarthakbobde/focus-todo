// Pets in a real browser: drops from a history, hatching, feeding into a mount, taking one along, the battle bonus,
// persistence across a reload, and the phone layout.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const BASE = process.env.BASE_URL || 'http://localhost:8787'
const SHOT = process.env.SHOT_DIR
// A reload can occasionally hang while the service worker swaps; one retry keeps the suite from flaking.
// Saves to IndexedDB are async: give the last change a moment to land before the page goes away (slow CI machines need it).
const reloadApp = async (page, sel) => { await page.waitForTimeout(600); await page.reload(); await page.waitForSelector(sel, { timeout: 15000 }) } // no retry: a reload that does not render is a bug (it once hid the blank-page hydration race)
const step = (n) => console.log('✓', n)
const num = (t) => Number(String(t).replace(/[^\d]/g, ''))

// 150 days with one 25-minute session each: enough history that eggs, potions and treats have dropped.
const seed = () => {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone, DAY = 86400000, sod = new Date(); sod.setHours(0, 0, 0, 0)
  const sessions = []
  for (let d = 150; d >= 1; d--) { const t = sod.getTime() - d * DAY + 9 * 3600000; sessions.push({ id: `s${d}`, taskId: null, startedAt: t, durationMs: 25 * 60000, status: 'completed', updatedAt: t }) }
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
  await page.click('nav button:text("Hero")'); await page.waitForSelector('[data-testid=pets]')

  const eggs = page.locator('[data-testid=pet-inventory] [data-egg]'), potions = page.locator('[data-testid=pet-inventory] [data-potion]')
  assert.ok(await eggs.count() >= 2, 'some eggs dropped'); assert.ok(await potions.count() >= 2, 'some potions dropped')
  const food0 = num(await page.textContent('[data-testid=food-count] b')); assert.ok(food0 >= 10, `treats dropped (${food0})`)
  assert.match(await page.textContent('[data-testid=pets] .forest-head'), /0\s*\/ 30 pets/)
  for (const a of ['[data-testid=pet-inventory] .item-art rect']) assert.ok(await page.locator(a).count() > 40, 'inventory is pixel art')
  assert.ok(await page.locator('.coll.empty').count() === 30, 'the whole collection is shown as empty slots'); step(`drops: ${await eggs.count()} egg kinds, ${await potions.count()} potion kinds, ${food0} treats; 30 empty slots`)

  // Hatching needs both an egg and a potion.
  assert.equal(await page.isDisabled('.pet-hatch button'), true)
  const sp = await eggs.first().getAttribute('data-egg'), po = await potions.first().getAttribute('data-potion'), key = `${sp}:${po}`
  const eggsBefore = num((await eggs.first().textContent()).match(/×(\d+)/)[1])
  await eggs.first().click(); assert.equal(await page.isDisabled('.pet-hatch button'), true)
  await potions.first().click(); assert.equal(await page.isDisabled('.pet-hatch button'), false)
  await page.click('.pet-hatch button')
  assert.match(await page.textContent('[data-testid=pets] .forest-head'), /1\s*\/ 30 pets/)
  assert.equal(await page.locator(`[data-card="${key}"]`).count(), 1)
  const eggsAfter = (await page.locator(`[data-testid=pet-inventory] [data-egg=${sp}]`).count()) ? num((await page.locator(`[data-testid=pet-inventory] [data-egg=${sp}]`).textContent()).match(/×(\d+)/)[1]) : 0
  assert.equal(eggsAfter, eggsBefore - 1); step(`hatched a ${key}: one egg and one potion used`)
  assert.match(await page.textContent('[data-testid=battle]'), /\+0\.5% from 1 pet/); step('the battle shows the pet bonus')

  // Feed it into a mount.
  for (let i = 1; i <= 5; i++) {
    await page.click(`[data-card="${key}"] .pet-actions button:has-text("🍎")`)
    assert.equal(num(await page.textContent('[data-testid=food-count] b')), food0 - i)
  }
  assert.match(await page.textContent(`[data-card="${key}"]`), /Mount/); assert.equal(await page.locator(`[data-card="${key}"] button:has-text("🍎")`).count(), 0)
  assert.match(await page.textContent('[data-testid=pets] .forest-head'), /1\s*mounts/); assert.match(await page.textContent('[data-testid=battle]'), /\+1% from 1 pet \(1 mount\)/); step('five treats grew it into a mount (+1% in the battle)')

  // Take it along / ride it: it shows beside the hero.
  assert.equal(await page.locator('.hero-companions .pet-art').count(), 0)
  await page.click(`[data-card="${key}"] button:has-text("Take along")`); assert.equal(await page.locator('.hero-companions .pet-art').count(), 1)
  await page.click(`[data-card="${key}"] button:has-text("Ride")`); assert.equal(await page.locator('.hero-companions .pet-art').count(), 2); step('the pet and the mount appear beside the hero')
  const gear = () => page.click('[data-testid=look-toggle]'), shot = async (n) => { if (SHOT) { await gear(); await page.locator('.hero-figure').screenshot({ path: `${SHOT}/${n}.png` }); await gear() } }
  await gear()
  await page.click('[data-testid=view-pick] button:text("Hero")'); assert.equal(await page.locator('.hero-companions').count(), 0); assert.ok(await page.isVisible('.hero-avatar'))
  await page.click('[data-testid=view-pick] button:text("Pet")'); assert.equal(await page.locator('.hero-avatar').count(), 0); assert.equal(await page.locator('.hero-companions .pet-art').count(), 2); await shot('view-pet')
  await page.click('[data-testid=view-pick] button:text("Together")'); assert.ok(await page.isVisible('.hero-avatar')); assert.equal(await page.locator('.hero-companions .pet-art').count(), 2); await shot('view-both')
  await gear(); step('the gear menu shows just the hero, just the pet, or both together')
  await page.click('nav button:text("Tasks")'); await page.waitForSelector('[data-testid=arena]'); assert.equal(await page.locator('.arena-unit.is-pet').count(), 1); assert.equal(await page.locator('.arena-unit.is-mount').count(), 1)
  if (SHOT) await page.locator('[data-testid=arena]').screenshot({ path: `${SHOT}/arena-pets.png` })
  await page.click('nav button:text("Hero")'); await page.waitForSelector('[data-testid=battle]'); step('the pet and mount are drawn large in the arena, standing in front of the hero')
  if (SHOT) { await page.locator('[data-testid=pets]').screenshot({ path: `${SHOT}/pets-panel.png` }); await page.locator('.hero').first().screenshot({ path: `${SHOT}/pets-hero.png` }) }

  await reloadApp(page, '.timer'); await page.click('nav button:text("Hero")'); await page.waitForSelector('[data-testid=pets]')
  assert.match(await page.textContent('[data-testid=pets] .forest-head'), /1\s*\/ 30 pets.*1\s*mounts/); assert.equal(await page.locator('.hero-companions .pet-art').count(), 2)
  assert.equal(num(await page.textContent('[data-testid=food-count] b')), food0 - 5); step('the collection, treats and equipped pets survive a reload')

  await page.setViewportSize({ width: 375, height: 800 }); await page.waitForSelector('[data-testid=pets]')
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 0, 'no sideways scroll')
  await page.locator('[data-testid=pets]').scrollIntoViewIfNeeded(); if (SHOT) { await page.locator('[data-testid=pets]').screenshot({ path: `${SHOT}/pets-phone.png` }); await page.locator('.hero').first().screenshot({ path: `${SHOT}/pets-hero-phone.png` }) }
  step('pets fit on a phone with no sideways scrolling')

  assert.deepEqual(errors, [], 'no console errors')
  await browser.close(); console.log('\nPETS E2E PASSED')
})().catch((e) => { console.error(e); process.exit(1) })
