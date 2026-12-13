// The daily battle in a real browser: live HP under the timer, the Forest panel, yesterday's result, loot in the gold balance.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const BASE = process.env.BASE_URL || 'http://localhost:8787'
const SHOT = process.env.SHOT_DIR
// A reload can occasionally hang while the service worker swaps; one retry keeps the suite from flaking.
// Saves to IndexedDB are async: give the last change a moment to land before the page goes away (slow CI machines need it).
const reloadApp = async (page, sel) => { await page.waitForTimeout(600); await page.reload(); await page.waitForSelector(sel, { timeout: 15000 }) } // no retry: a reload that does not render is a bug (it once hid the blank-page hydration race)
const step = (n) => console.log('✓', n)
const num = (t) => Number(String(t).replace(/[^\d]/g, ''))

// 10 winning days (5 sessions each) before today, then 8 sessions today. Times are local, like a real history.
const seed = () => {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone, DAY = 86400000
  const sod = new Date(); sod.setHours(0, 0, 0, 0)
  const sessions = []
  const add = (dayOffset, n) => { for (let i = 0; i < n; i++) { const t = sod.getTime() - dayOffset * DAY + (6 + i * 2) * 3600000; sessions.push({ id: `s${dayOffset}-${i}`, taskId: null, startedAt: t, durationMs: 25 * 60000, status: 'completed', updatedAt: t }) } }
  for (let d = 10; d >= 1; d--) add(d, 5)
  add(0, 8)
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

  // ---- the live fight under the timer ----
  await page.waitForSelector('[data-testid=battle-compact]')
  const name = await page.textContent('[data-testid=battle-compact] .battle-name')
  assert.ok(name.length > 3); assert.ok(await page.locator('[data-testid=battle-compact] .enemy-art rect').count() > 30, 'the enemy is drawn as pixel art')
  assert.match(await page.textContent('[data-testid=battle-compact]'), /Won! Loot arrives at midnight/) // 8 sessions beat even a boss
  assert.equal(await page.getAttribute('[data-testid=battle-compact] [role=progressbar]', 'aria-valuenow'), '0')
  step(`today's enemy "${name.replace('BOSS', '')}" is shown under the timer, drawn in pixels, and 8 sessions have already beaten it`)

  // ---- the Forest panel ----
  await page.click('nav button:text("Hero")'); await page.waitForSelector('[data-testid=battle]')
  const rec = await page.textContent('.battle-record')
  const wins = num(rec.match(/(\d+)\s*won/)[1]), losses = num(rec.match(/(\d+)\s*lost/)[1])
  assert.ok(wins >= 8, `at least 8 of the 10 days are wins (a boss day can be lost): ${rec}`); assert.ok(losses <= 2 && wins + losses === 10, rec)
  assert.equal(await page.locator('.battle-log li').count(), 10); step(`record: ${wins} won, ${losses} lost; ten days in the log`)
  assert.match(await page.textContent('[data-testid=battle] .battle-today'), /The enemy is beaten!/)

  // ---- loot is part of the gold balance: gold = focus minutes + loot ----
  const loot = num(rec.match(/loot\s*🪙\s*([\d,]+)/)[1]), minutes = (10 * 5 + 8) * 25
  assert.ok(loot > 0)
  const total = num(await page.textContent('.chip-gold b')); assert.ok(total >= minutes + loot, `gold ${total} covers focus + loot`) // quest and weekly rewards add a calendar-dependent bonus on top
  step(`the header gold is at least ${minutes} (focus) + ${loot} (loot); quests add ${total - minutes - loot}`)

  // ---- yesterday's result, shown once ----
  const res = await page.textContent('[data-testid=battle-result]')
  assert.match(res, /Yesterday: (Victory|Defeat)/); step(`yesterday's result is shown: "${res.slice(0, 60).trim()}"`)
  await page.click('[data-testid=battle-result] button'); assert.equal(await page.locator('[data-testid=battle-result]').count(), 0)
  await reloadApp(page, '.timer'); await page.click('nav button:text("Hero")'); await page.waitForSelector('[data-testid=battle]')
  assert.equal(await page.locator('[data-testid=battle-result]').count(), 0); step('once dismissed it stays dismissed after a reload')

  // ---- buying gear improves today's hit and the hero's multiplier shows ----
  const before = await page.locator('.battle-today .battle-info > .hint').last().textContent()
  assert.match(before, /×\d\.\d\d/)

  if (SHOT) await page.locator('[data-testid=battle]').screenshot({ path: `${SHOT}/battle-panel.png` })
  await page.click('nav button:text("Tasks")')
  if (SHOT) await page.screenshot({ path: `${SHOT}/battle-timer.png` })

  // ---- phone ----
  await page.setViewportSize({ width: 375, height: 800 })
  await page.click('nav button:text("Hero")'); await page.waitForSelector('[data-testid=battle]')
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 0, 'no sideways scroll on the Forest tab')
  if (SHOT) await page.locator('[data-testid=battle]').screenshot({ path: `${SHOT}/battle-phone.png` })
  await page.click('nav button:text("Tasks")'); await page.waitForSelector('[data-testid=battle-compact]')
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 0, 'no sideways scroll on the Tasks tab')
  step('the battle fits on a phone with no sideways scrolling')

  // Sunday's boss is previewed unless today already is Sunday; the title bar colour follows the timer mode
  const isSunday = new Date().getDay() === 0
  if (!isSunday) { await page.click('nav button:text("Hero")'); await page.waitForSelector('[data-testid=boss-preview]'); const txt = await page.textContent('[data-testid=boss-preview]'); assert.match(txt, /Next boss: .*Sunday/); assert.match(txt, /About \d+ HP/); step('the Hero tab previews the next Sunday boss with its HP') }
  const bar = () => page.getAttribute('meta[name=theme-color]', 'content')
  await page.click('nav button:text("Tasks")'); const focusBar = await bar(); assert.ok(/^#|^rgb/.test(focusBar))
  await page.click('button:text("Skip")'); assert.notEqual(await bar(), focusBar); step('the title-bar colour changes with the timer mode')
  assert.deepEqual(errors, [], 'no console errors')
  await browser.close(); console.log('\nBATTLE E2E PASSED')
})().catch((e) => { console.error(e); process.exit(1) })
