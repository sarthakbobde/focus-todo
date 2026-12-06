// Gold stuck at 0 because purchases outlived their gold: the Hero tab explains it and refunds them.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const BASE = process.env.BASE_URL || 'http://localhost:8787'
const step = (n) => console.log('✓', n)
const num = (t) => Number(String(t).replace(/[^\d]/g, ''))
;(async () => {
  const browser = await chromium.launch()
  const page = await (await browser.newContext({ viewport: { width: 1400, height: 900 } })).newPage(); const errors = []
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('dialog', (d) => d.accept())
  await page.addInitScript(() => { // 75 focused minutes (75 gold) but 450 gold of purchases left over
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone, t0 = Date.now() - 3 * 3600000
    const sessions = [0, 1, 2].map((i) => ({ id: `s${i}`, taskId: null, startedAt: t0 + i * 3600000 / 2, durationMs: 25 * 60000, status: 'completed', updatedAt: 1 }))
    const unlocks = [{ id: 'army-squire-1', cost: 100, updatedAt: 1 }, { id: 'weapon-bow', cost: 350, updatedAt: 1 }]
    localStorage.setItem('focus-todo-v1', JSON.stringify({ version: 5, state: { projects: [{ id: 'inbox', name: 'Inbox', updatedAt: 0 }], tasks: [], sessions, unlocks, goals: [], settings: { focusMin: 25, shortMin: 5, longMin: 15, longEvery: 4, autoStartNext: false, alarm: true, noise: 'off', accent: 'default', alarmSound: 'beep', treeSet: 'default', timeZone: tz }, activeTaskId: null, mode: 'focus', status: 'idle', endsAt: null, remainingMs: 1500000, resumedAt: null, startedAt: null, focusCount: 0, timerUpdatedAt: 0, prefsUpdatedAt: 0, cursor: 0, dirty: {} } }))
  })
  await page.goto(BASE); await page.waitForSelector('.timer')
  assert.equal(num(await page.textContent('.chip-gold b')), 0); await page.click('nav button:text("Hero")'); await page.waitForSelector('[data-testid=refund-note]')
  // 75 from focus minutes, plus whatever daily-quest gold the clock happened to earn
  const earned = Number(/earned (\d+) · spent 450/.exec(await page.textContent('[data-testid=gold-ledger]'))?.[1]); assert.ok(earned >= 75 && earned < 450); step(`gold is 0 and the ledger explains why: earned ${earned}, spent 450`)
  await page.click('button:text("Refund my purchases")'); await page.waitForFunction(() => document.querySelector('[data-testid=refund-note]') === null)
  assert.equal(num(await page.textContent('.chip-gold b')), earned); assert.match(await page.textContent('[data-testid=gold-ledger]'), new RegExp(`earned ${earned} · spent 0`)); step('refunding gives the gold back')
  assert.match(await page.textContent('[data-testid=army] .forest-head'), /0\s*\/ 10 units/); step('and the army purchase is undone')
  await page.click('nav button:text("Settings")'); assert.match(await page.textContent('[data-testid=app-version]'), /App version: [0-9a-f]{7}|App version: dev/); step('Settings shows which build you are running')
  assert.deepEqual(errors, [], 'no console errors'); await browser.close(); console.log('\nREFUND E2E PASSED')
})().catch((e) => { console.error(e); process.exit(1) })
