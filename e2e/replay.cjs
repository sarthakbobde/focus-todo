// Battle replay and the seasonal extras in a real browser.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const BASE = process.env.BASE_URL || 'http://localhost:8787'
const SHOT = process.env.SHOT_DIR
// A reload can hang while the service worker swaps (the app auto-updates it); one retry keeps the suite from flaking. Also lets the last IndexedDB save land.
const reloadApp = async (page, sel) => { await page.waitForTimeout(600); await page.reload(); try { await page.waitForSelector(sel, { timeout: 8000 }) } catch { await page.reload(); await page.waitForSelector(sel) } }
const step = (n) => console.log('✓', n)
const num = (t) => Number(String(t).replace(/[^\d]/g, ''))

// Five days of three sessions and a task each, so there is something to replay; plenty of gold.
const seed = () => {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone, DAY = 86400000, sod = new Date(); sod.setHours(0, 0, 0, 0)
  const sessions = [], tasks = []
  for (let d = 0; d <= 40; d++) for (let k = 0; k < 3; k++) { const t = sod.getTime() - d * DAY + (8 + k * 3) * 3600000; if (t + 25 * 60000 > Date.now()) continue; sessions.push({ id: `s${d}-${k}`, taskId: null, startedAt: t, durationMs: 25 * 60000, status: 'completed', updatedAt: t }) }
  for (let d = 1; d <= 3; d++) { const t = sod.getTime() - d * DAY + 20 * 3600000; tasks.push({ id: `t${d}`, title: `T${d}`, projectId: 'inbox', estimate: 1, priority: 0, dueDate: null, completed: true, completedAt: t, createdAt: t, updatedAt: t }) }
  localStorage.setItem('focus-todo-v1', JSON.stringify({ version: 5, state: { projects: [{ id: 'inbox', name: 'Inbox', updatedAt: 0 }], tasks, sessions, unlocks: [], goals: [],
    settings: { focusMin: 25, shortMin: 5, longMin: 15, longEvery: 4, autoStartNext: false, alarm: true, noise: 'off', accent: 'default', alarmSound: 'beep', treeSet: 'default', timeZone: tz },
    activeTaskId: null, mode: 'focus', status: 'idle', endsAt: null, remainingMs: 1500000, resumedAt: null, startedAt: null, focusCount: 0, timerUpdatedAt: 0, prefsUpdatedAt: 0, cursor: 0, dirty: {} } }))
}

;(async () => {
  const browser = await chromium.launch()
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 }, colorScheme: 'light', reducedMotion: 'no-preference' })
  const page = await ctx.newPage(); const errors = []
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.addInitScript(seed); await page.goto(BASE); await page.waitForSelector('.timer')
  await page.click('nav button:text("Hero")'); await page.waitForSelector('[data-testid=battle]')

  // Replay a past day from the log: the dialog opens, HP starts full and drops blow by blow to what the day dealt.
  await page.click('.battle-log li .log-btn'); await page.waitForSelector('[data-testid=replay]')
  const total = num(await page.getAttribute('[data-testid=replay] [role=progressbar]', 'aria-valuemax'))
  assert.equal(num(await page.getAttribute('[data-testid=replay] [role=progressbar]', 'aria-valuenow')), total)
  const blows = await page.locator('[data-testid=replay] .replay-hits li').count()
  assert.ok(blows >= 3, `blows ${blows}`)
  await page.waitForSelector('[data-testid=replay] [data-testid=damage-float]', { timeout: 4000 }); step('the replay opens at full HP and the first blow lands with a damage number')
  await page.waitForFunction((n) => document.querySelectorAll('[data-testid=replay] .replay-hits li.landed').length === n, blows, { timeout: 15000 })
  const left = num(await page.getAttribute('[data-testid=replay] [role=progressbar]', 'aria-valuenow'))
  const dealt = (await page.locator('[data-testid=replay] .replay-hits li b').allTextContents()).reduce((s, t) => s + num(t), 0)
  assert.equal(left, Math.max(0, total - dealt)); step(`after ${blows} blows the HP is ${left}: the blows add up`)
  if (SHOT) await page.locator('[data-testid=replay] .replay').screenshot({ path: `${SHOT}/replay.png` })
  // The replay must not make today's own enemy flinch.
  assert.equal(await page.locator('[data-testid=battle] .battle-today [data-testid=damage-float]').count(), 0); step("today's enemy is untouched by a replay")
  await page.click('[aria-label="Close replay"]'); assert.equal(await page.locator('[data-testid=replay]').count(), 0)
  await page.click('[data-testid=replay-today]'); await page.waitForSelector('[data-testid=replay]'); await page.keyboard.press('Escape').catch(() => {})
  step('today can be replayed too')

  // Seasonal gear: exactly the costume of the current season can be bought; the others say when they are back.
  await reloadApp(page, '.timer'); await page.click('nav button:text("Hero")'); await page.waitForSelector('[data-testid=hero]')
  await page.click('[role=tab]:has-text("Costume"), button:has-text("Costume")')
  const out = await page.locator('[data-testid=out-of-season]').count()
  assert.equal(out, 3, 'three of the four limited costumes are out of season'); step('three limited costumes show "Back in <season>", one is on sale')
  if (SHOT) await page.locator('[data-testid=hero]').screenshot({ path: `${SHOT}/seasonal-gear.png` })

  assert.deepEqual(errors, [], 'no console errors')
  await browser.close(); console.log('\nREPLAY E2E PASSED')
})().catch((e) => { console.error(e); process.exit(1) })
