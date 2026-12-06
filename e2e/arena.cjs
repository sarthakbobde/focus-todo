// The fight scene: hero, army and enemy, reacting to a finished session.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const BASE = process.env.BASE_URL || 'http://localhost:8787'
const step = (n) => console.log('✓', n)
const seed = () => {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
  const unlocks = ['army-squire-1', 'army-archer-1', 'army-mage-1', 'weapon-iron'].map((id) => ({ id, cost: 1, updatedAt: 1 }))
  localStorage.setItem('focus-todo-v1', JSON.stringify({ version: 5, state: { projects: [{ id: 'inbox', name: 'Inbox', updatedAt: 0 }], tasks: [], sessions: [], unlocks, goals: [],
    settings: { focusMin: 25, shortMin: 5, longMin: 15, longEvery: 4, autoStartNext: false, alarm: true, noise: 'off', accent: 'default', alarmSound: 'beep', treeSet: 'default', timeZone: tz },
    activeTaskId: null, mode: 'focus', status: 'idle', endsAt: null, remainingMs: 1500000, resumedAt: null, startedAt: null, focusCount: 0, timerUpdatedAt: 0, prefsUpdatedAt: 0, cursor: 0, dirty: {} } }))
}
;(async () => {
  const browser = await chromium.launch()
  const page = await (await browser.newContext({ viewport: { width: 1300, height: 900 } })).newPage(); const errors = []
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.clock.install({ time: new Date(2026, 11, 9, 12, 0) }) // a Wednesday, midday
  await page.addInitScript(seed); await page.goto(BASE); await page.waitForSelector('[data-testid=arena]'); await page.clock.runFor(100)
  assert.equal(await page.locator('.arena-unit').count(), 3); assert.ok(await page.isVisible('[data-testid=arena-hero]')); assert.ok(await page.isVisible('[data-testid=enemy-live]'))
  step('under the timer: your hero, your 3 army units and the day\'s enemy share one scene')
  assert.equal(await page.locator('.arena-hero.lunge').count(), 0)
  await page.click('button:text("Start")'); await page.clock.runFor(25 * 60000 - 500)
  for (let i = 0; i < 30 && !(await page.locator('.arena-hero.lunge').count()); i++) await page.clock.runFor(100) // the blow lands a moment after the session ends
  await page.clock.runFor(100)
  assert.equal(await page.locator('.arena-hero.lunge').count(), 1); assert.ok(await page.isVisible('[data-testid=damage-float]'))
  assert.equal(await page.locator('.arena-unit.charge, .arena-unit.shoot').count(), 1); step('finishing a session: the hero lunges, one army unit joins in, and the damage number pops up')
  await page.clock.runFor(2500); assert.equal(await page.locator('.arena-hero.lunge').count(), 0); step('then everyone returns to their place')
  assert.equal(await page.getAttribute('.sfx-toggle', 'aria-pressed'), 'true'); await page.click('.sfx-toggle'); assert.equal(await page.getAttribute('.sfx-toggle', 'aria-pressed'), 'false')
  assert.equal(await page.evaluate(() => localStorage.getItem('focus-todo-fight-sound')), '0'); step('the speaker button mutes fight sounds, remembered on this device')
  await page.click('.sfx-toggle'); assert.equal(await page.evaluate(() => localStorage.getItem('focus-todo-fight-sound')), '1')
  const before = await page.innerHTML('[data-testid=arena-hero]'); await page.click('[data-testid=look-toggle]')
  await page.click('[data-testid=look-pop] button:text("Fierce")'); assert.notEqual(await page.innerHTML('[data-testid=arena-hero]'), before)
  await page.click('[data-testid=look-toggle]'); assert.equal(await page.locator('[data-testid=look-pop]').count(), 0); step("the hero's face can be changed right from the arena")
  // phone width: the scene scales down and nothing scrolls sideways
  await page.setViewportSize({ width: 390, height: 800 }); await page.clock.runFor(100)
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)); step('the scene fits a phone screen')
  assert.deepEqual(errors, [], 'no console errors'); await browser.close(); console.log('\nARENA E2E PASSED')
})().catch((e) => { console.error(e); process.exit(1) })
