// Daily quests, weekly challenge and season in a real browser.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const BASE = process.env.BASE_URL || 'http://localhost:8787'
const SHOT = process.env.SHOT_DIR
// A reload can hang while the service worker swaps (the app auto-updates it); one retry keeps the suite from flaking. Also lets the last IndexedDB save land.
const reloadApp = async (page, sel) => { await page.waitForTimeout(600); await page.reload(); try { await page.waitForSelector(sel, { timeout: 8000 }) } catch { await page.reload(); await page.waitForSelector(sel) } }
const step = (n) => console.log('✓', n)

// A week of heavy focus (4 x 50 min a day, 12 tasks) so the weekly challenge is certainly won, plus today untouched.
const seed = () => {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone, DAY = 86400000, sod = new Date(); sod.setHours(0, 0, 0, 0)
  const sessions = [], tasks = []
  for (let d = 1; d <= 7; d++) for (let k = 0; k < 4; k++) { const t = sod.getTime() - d * DAY + (8 + k * 2) * 3600000; sessions.push({ id: `s${d}-${k}`, taskId: null, startedAt: t, durationMs: 50 * 60000, status: 'completed', updatedAt: t }) }
  for (let i = 0; i < 12; i++) { const t = sod.getTime() - DAY + 12 * 3600000; tasks.push({ id: `t${i}`, title: `Done ${i}`, projectId: 'inbox', estimate: 1, priority: 0, dueDate: null, completed: true, completedAt: t, createdAt: t, updatedAt: t }) }
  localStorage.setItem('focus-todo-v1', JSON.stringify({ version: 5, state: { projects: [{ id: 'inbox', name: 'Inbox', updatedAt: 0 }], tasks, sessions, unlocks: [], goals: [],
    settings: { focusMin: 25, shortMin: 5, longMin: 15, longEvery: 4, autoStartNext: false, alarm: true, noise: 'off', accent: 'default', alarmSound: 'beep', treeSet: 'default', timeZone: tz },
    activeTaskId: null, mode: 'focus', status: 'idle', endsAt: null, remainingMs: 1500000, resumedAt: null, startedAt: null, focusCount: 0, timerUpdatedAt: 0, prefsUpdatedAt: 0, cursor: 0, dirty: {} } }))
}

;(async () => {
  const browser = await chromium.launch()
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 }, colorScheme: 'light' })
  const page = await ctx.newPage(); const errors = []
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.addInitScript(seed); await page.goto(BASE); await page.waitForSelector('.timer')

  assert.equal(await page.locator('[data-testid=quest-mini] [data-quest]').count(), 3)
  step('the Today card lists three quests')

  await page.click('nav button:text("Hero")'); await page.waitForSelector('[data-testid=quests]')
  const tiers = await page.locator('[data-testid=quests] [data-quest]').evaluateAll((els) => els.map((e) => e.getAttribute('data-tier')))
  assert.deepEqual(tiers, ['easy', 'medium', 'hard'])
  const ids = await page.locator('[data-testid=quests] [data-quest]').evaluateAll((els) => els.map((e) => e.getAttribute('data-quest')))
  assert.equal(new Set(ids).size, 3); step('the Hero tab shows one easy, one medium and one hard quest')

  assert.match(await page.textContent('[data-testid=weekly]'), /Weekly challenge/)
  assert.match(await page.textContent('[data-testid=season]'), /Winter|Spring|Summer|Autumn/)
  step('the weekly challenge and the season are shown')

  // The quest list is the same after a reload (it comes from the date, nothing is stored).
  await reloadApp(page, '.timer'); await page.click('nav button:text("Hero")'); await page.waitForSelector('[data-testid=quests]')
  const again = await page.locator('[data-testid=quests] [data-quest]').evaluateAll((els) => els.map((e) => e.getAttribute('data-quest')))
  assert.deepEqual(again, ids); step('the same quests after a reload')

  if (SHOT) await page.locator('[data-testid=quests]').screenshot({ path: `${SHOT}/quests.png` })
  await page.setViewportSize({ width: 375, height: 800 }); await page.waitForSelector('[data-testid=quests]')
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 0, 'no sideways scroll')
  step('quests fit a phone')

  assert.deepEqual(errors, [], 'no console errors')
  await browser.close(); console.log('\nQUESTS E2E PASSED')
})().catch((e) => { console.error(e); process.exit(1) })
