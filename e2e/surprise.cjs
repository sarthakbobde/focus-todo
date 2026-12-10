// Daily treasure chest, seasonal weather and poking the hero, in a real browser.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const BASE = process.env.BASE_URL || 'http://localhost:8787'
const SHOT = process.env.SHOT_DIR
const step = (n) => console.log('✓', n)
const seed = (todayCount) => {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone, DAY = 86400000
  const sod = new Date(); sod.setHours(0, 0, 0, 0)
  const sessions = []
  for (let i = 0; i < todayCount; i++) { const t = sod.getTime() + (1 + i) * 1800000; sessions.push({ id: `t${i}`, taskId: null, startedAt: t, durationMs: 25 * 60000, status: 'completed', updatedAt: t }) }
  const y = sod.getTime() - DAY + 9 * 3600000; sessions.push({ id: 'y0', taskId: null, startedAt: y, durationMs: 25 * 60000, status: 'completed', updatedAt: y }) // yesterday: one session, no chest
  localStorage.setItem('focus-todo-v1', JSON.stringify({ version: 5, state: { projects: [{ id: 'inbox', name: 'Inbox', updatedAt: 0 }], tasks: [], sessions, unlocks: [], goals: [],
    settings: { focusMin: 25, shortMin: 5, longMin: 15, longEvery: 4, autoStartNext: false, alarm: true, noise: 'off', accent: 'default', alarmSound: 'beep', treeSet: 'default', timeZone: tz },
    activeTaskId: null, mode: 'focus', status: 'idle', endsAt: null, remainingMs: 1500000, resumedAt: null, startedAt: null, focusCount: 0, timerUpdatedAt: 0, prefsUpdatedAt: 0, cursor: 0, dirty: {} } }))
}
const season = (m) => (m === 11 || m <= 1 ? 'winter' : m <= 4 ? 'spring' : m <= 7 ? 'summer' : 'autumn')

;(async () => {
  const browser = await chromium.launch(); const errors = []
  const open = async (n, viewport = { width: 1400, height: 950 }) => {
    const ctx = await browser.newContext({ viewport }); const p = await ctx.newPage()
    p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    await p.addInitScript(seed, n); await p.goto(BASE); await p.waitForSelector('.timer'); return p
  }

  // one session today: the chest is still locked, and the Today card says how close it is
  const A = await open(1)
  assert.match(await A.textContent('[data-testid=chest-chip]'), /1 more session to today's chest/); step('Today card: "🎁 1 more session to today\'s chest"')
  await A.click('nav button:text("Hero")'); await A.waitForSelector('[data-testid=chest]')
  assert.equal(await A.getAttribute('[data-testid=chest]', 'class').then((c) => c.includes('locked')), true)
  assert.ok(await A.isDisabled('[data-testid=chest-open]')); assert.match(await A.textContent('[data-testid=chest]'), /Locked\. Finish 1 more focus session/); step('Hero tab: the chest is locked and cannot be opened')

  // two sessions: it glows, opens with a show, pays, and stays open after a reload
  const B = await open(2)
  assert.match(await B.textContent('[data-testid=chest-chip]'), /Treasure chest ready/); step('two sessions: the Today card announces the chest')
  await B.click('nav button:text("Hero")'); await B.waitForSelector('[data-testid=chest].earned')
  assert.equal(await B.getAttribute('[data-testid=chest]', 'data-phase'), 'closed'); assert.match(await B.textContent('[data-testid=chest]'), /Tap the chest to open it/)
  if (SHOT) await B.locator('[data-testid=chest]').screenshot({ path: `${SHOT}/chest-ready.png` })
  await B.click('[data-testid=chest-open]', { force: true }) // it bobs, so it is never "stable" for Playwright; people can tap it fine
  assert.equal(await B.getAttribute('[data-testid=chest]', 'data-phase'), 'shaking'); step('tapping it shakes the chest first')
  await B.waitForSelector('[data-testid=chest][data-phase=open]')
  const gold = Number((await B.textContent('[data-testid=chest-gold]')).replace(/\D/g, ''))
  assert.ok(gold >= 12 && gold <= 200, `loot ${gold}`); assert.match(await B.textContent('[data-testid=chest-rarity]'), /Common|Rare|Epic|Legendary/)
  assert.equal(await B.locator('.chest-coins i').count(), 18)
  await B.waitForTimeout(700); if (SHOT) await B.locator('[data-testid=chest]').screenshot({ path: `${SHOT}/chest-open.png` })
  assert.match(await B.textContent('[data-testid=chest] .forest-head'), new RegExp(`1 chest found · ${gold} gold`)); step(`it bursts open: ${await B.textContent('[data-testid=chest-rarity]')} +${gold} gold, coins fly, and the tally agrees`)
  // the chest's gold is really in the balance: same history minus the chest = the difference
  const earnedB = Number(/earned ([\d,]+)/.exec(await B.textContent('[data-testid=gold-ledger]'))[1].replace(/,/g, ''))
  await B.click('nav button:text("Tasks")'); assert.equal(await B.locator('[data-testid=chest-chip]').count(), 0); step('once opened, the Today card stops announcing it')
  await B.waitForTimeout(500); await B.reload(); await B.waitForSelector('.timer'); await B.click('nav button:text("Hero")')
  assert.equal(await B.getAttribute('[data-testid=chest]', 'data-phase'), 'open'); assert.ok(await B.isDisabled('[data-testid=chest-open]')); step('after a reload it stays open: no second opening, no second payout')
  await A.click('nav button:text("Hero")')
  const earnedA = Number(/earned ([\d,]+)/.exec(await A.textContent('[data-testid=gold-ledger]'))[1].replace(/,/g, ''))
  assert.ok(earnedB - earnedA >= gold + 25, `B earned ${earnedB}, A ${earnedA}, chest ${gold}`); step(`the gold reached the balance (${earnedA} → ${earnedB}: one more session + the chest)`)

  // seasonal weather in the arena
  const want = season(new Date().getMonth())
  await B.click('nav button:text("Tasks")'); await B.waitForSelector('[data-testid=arena] [data-testid=weather]')
  assert.equal(await B.getAttribute('[data-testid=arena] [data-testid=weather]', 'data-season'), want); assert.equal(await B.locator('[data-testid=arena] .weather i').count(), 22)
  if (SHOT) await B.locator('[data-testid=arena]').screenshot({ path: `${SHOT}/weather.png` })
  step(`the arena has ${want} weather`)

  // poke the hero
  await B.click('nav button:text("Hero")')
  await B.locator('[data-testid=hero] .hero-avatar').click({ force: true }); await B.waitForSelector('[data-testid=hero-bubble]')
  const first = await B.textContent('[data-testid=hero-bubble]'); assert.ok(first.length > 5)
  await B.locator('[data-testid=hero] .hero-avatar').click({ force: true }); assert.notEqual(await B.textContent('[data-testid=hero-bubble]'), first); step(`poking the hero makes them hop and talk ("${first}"), a new line each time`)
  await B.waitForTimeout(2700) // let the poke counter cool down, then six quick pokes
  for (let i = 0; i < 6; i++) await B.locator('[data-testid=hero] .hero-avatar').click({ force: true, delay: 0 })
  assert.match(await B.textContent('[data-testid=hero-bubble]'), /dizzy/); assert.ok(await B.locator('.hero-figure.spin').count()); step('poke fast enough and they spin until dizzy')
  if (SHOT) await B.locator('[data-testid=hero] .hero-top').screenshot({ path: `${SHOT}/poke.png` })
  await B.locator('[data-testid=hero] .look-btn, [data-testid=hero-look-btn]').first().click().catch(() => {})
  await B.waitForTimeout(2800); assert.equal(await B.locator('[data-testid=hero-bubble]').count(), 0); step('the bubble goes away by itself')

  // phone: nothing spills sideways
  const P = await open(2, { width: 390, height: 844 }); await P.click('nav button:text("Hero")'); await P.waitForSelector('[data-testid=chest]')
  assert.ok(await P.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)); step('on a phone the page does not scroll sideways')

  assert.deepEqual(errors, []); await browser.close(); console.log('surprise OK')
})().catch((e) => { console.error(e); process.exit(1) })
