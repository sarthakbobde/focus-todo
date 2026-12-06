// The weekly campaign: the week's line-up, a survivor that stays on the field and helps, and the pre-start notice.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const BASE = process.env.BASE_URL || 'http://localhost:8787'
const step = (n) => console.log('✓', n)
const seed = () => {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone, at = (d, h) => new Date(2026, 11, d, h).getTime(), sessions = []
  const add = (d, n) => { for (let i = 0; i < n; i++) sessions.push({ id: `c${d}-${i}`, taskId: null, startedAt: at(d, 6 + i * 2), durationMs: 25 * 60000, status: 'completed', updatedAt: 1 }) }
  for (let d = 1; d <= 13; d++) add(d, 5)
  add(14, 8); add(15, 2) // Monday won, Tuesday lost
  localStorage.setItem('focus-todo-v1', JSON.stringify({ version: 5, state: { projects: [{ id: 'inbox', name: 'Inbox', updatedAt: 0 }], tasks: [], sessions, unlocks: [], goals: [],
    settings: { focusMin: 25, shortMin: 5, longMin: 15, longEvery: 4, autoStartNext: false, alarm: true, noise: 'off', accent: 'default', alarmSound: 'beep', treeSet: 'default', timeZone: tz },
    activeTaskId: null, mode: 'focus', status: 'idle', endsAt: null, remainingMs: 1500000, resumedAt: null, startedAt: null, focusCount: 0, timerUpdatedAt: 0, prefsUpdatedAt: 0, cursor: 0, dirty: {} } }))
}
;(async () => {
  const browser = await chromium.launch(); const errors = []
  const open = async (day) => { const p = await (await browser.newContext({ viewport: { width: 1300, height: 950 } })).newPage(); p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text())); await p.clock.install({ time: new Date(2026, 11, day, 12, 0) }); await p.addInitScript(seed); await p.goto(BASE); await p.waitForSelector('.arena'); await p.clock.runFor(100); return p }

  const before = await open(10) // the Thursday before the campaign starts
  await before.click('nav button:text("Hero")'); await before.waitForSelector('[data-testid=battle]')
  assert.equal(await before.locator('[data-testid=campaign]').count(), 0); assert.match(await before.textContent('[data-testid=campaign-soon]'), /weekly campaign/); assert.match(await before.textContent('[data-testid=battle] h3'), /Daily battle/)
  step('before the start date the old daily fight runs, with a notice that the campaign is coming')

  const p = await open(16) // Wednesday of the first campaign week
  assert.equal(await p.locator('[data-testid=survivor]').count(), 1); assert.match(await p.textContent('[data-testid=backlog-hint]'), /1 wounded enemy is still on the field/); assert.match(await p.textContent('[data-testid=enemy-hp]'), /includes \+\d+ from the backlog/)
  step('under the timer: Tuesday\'s survivor stands beside the enemy with an HP bar, and its help is added to the fight')
  await p.click('nav button:text("Hero")'); await p.waitForSelector('[data-testid=week-strip]')
  const states = await p.$$eval('[data-testid=week-strip] li', (els) => els.map((e) => e.dataset.state))
  assert.deepEqual(states, ['won', 'survivor', 'live', 'waiting', 'waiting', 'waiting', 'waiting']); assert.match(await p.textContent('[data-testid=battle] h3'), /Weekly campaign/)
  assert.match(await p.textContent('[data-testid=week-strip] li.boss'), /Boss/); assert.match(await p.textContent('[data-testid=week-strip] li.survivor'), /On the field · \d+% HP/)
  step('the week strip shows Monday won, Tuesday still on the field, Wednesday live, the rest waiting and the boss last')
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)); await p.setViewportSize({ width: 390, height: 800 }); await p.clock.runFor(100)
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)); step('it fits a phone screen')
  assert.deepEqual(errors, [], 'no console errors'); await browser.close(); console.log('\nCAMPAIGN E2E PASSED')
})().catch((e) => { console.error(e); process.exit(1) })
