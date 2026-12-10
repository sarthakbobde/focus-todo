// The Long Road (Journey tab), in a real browser: where the hero stands, the walk since the last visit,
// chapters, fog, the lore cards, and the phone layout.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const BASE = process.env.BASE_URL || 'http://localhost:8787'
const SHOT = process.env.SHOT_DIR
const step = (n) => console.log('✓', n)
// `count` 25-minute sessions before today, `todayN` today. `seen` = where this device last saw the hero (null: first visit).
const seed = ({ count, todayN, seen }) => {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone, DAY = 86400000, sod = new Date(); sod.setHours(0, 0, 0, 0)
  const sessions = []
  for (let i = 0; i < count; i++) { const t = sod.getTime() - (1 + Math.floor(i / 4)) * DAY + (8 + (i % 4)) * 3600000; sessions.push({ id: `p${i}`, taskId: null, startedAt: t, durationMs: 25 * 60000, status: 'completed', updatedAt: t }) }
  for (let i = 0; i < todayN; i++) { const t = sod.getTime() + 60000 + i * 1800000; sessions.push({ id: `t${i}`, taskId: null, startedAt: t, durationMs: 25 * 60000, status: 'completed', updatedAt: t }) }
  localStorage.setItem('focus-todo-v1', JSON.stringify({ version: 5, state: { projects: [{ id: 'inbox', name: 'Inbox', updatedAt: 0 }], tasks: [], sessions, unlocks: [], goals: [],
    settings: { focusMin: 25, shortMin: 5, longMin: 15, longEvery: 4, autoStartNext: false, alarm: true, noise: 'off', accent: 'default', alarmSound: 'beep', treeSet: 'default', timeZone: tz },
    activeTaskId: null, mode: 'focus', status: 'idle', endsAt: null, remainingMs: 1500000, resumedAt: null, startedAt: null, focusCount: 0, timerUpdatedAt: 0, prefsUpdatedAt: 0, cursor: 0, dirty: {} } }))
  if (seen != null && !sessionStorage.getItem('seeded')) { localStorage.setItem('focus-todo-journey-seen', String(seen)); sessionStorage.setItem('seeded', '1') }
}

;(async () => {
  const browser = await chromium.launch(); const errors = []
  const open = async (opts, viewport = { width: 1400, height: 950 }) => {
    const ctx = await browser.newContext({ viewport }); const p = await ctx.newPage()
    p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    await p.addInitScript(seed, opts); await p.goto(BASE); await p.waitForSelector('.timer'); await p.click('nav button:text("Journey")'); await p.waitForSelector('[data-testid=journey]'); return p
  }
  const state = (p, id) => p.getAttribute(`[data-testid=landmark-${id}]`, 'data-state')

  // a new hero: at home, the woods are next, everything after is fog
  const A = await open({ count: 0, todayN: 0, seen: null })
  assert.match(await A.textContent('[data-testid=journey-next]'), /Next stop: Whispering Woods · 1 h 0 min of focus away/)
  assert.deepEqual([await state(A, 'village'), await state(A, 'woods'), await state(A, 'lake'), await state(A, 'gate')], ['reached', 'next', 'hidden', 'hidden'])
  assert.equal(await A.locator('.fog').count(), 9); assert.match(await A.textContent('[data-testid=chapter-lake]'), /Chapter 3: \?\?\?/)
  assert.equal(await A.locator('[data-testid=chapter-pop]').count(), 0); step('a new hero starts at Hearthwick Village; the Woods are next, the rest is fog and "???"')

  // 20 sessions (500 min) before today + 2 today (50 min) = 550 min: past the Old Mill, heading for the Misty Peaks
  // Last time this device looked, the hero had walked 100 min: the visit replays the walk and unlocks Lake and Mill.
  const B = await open({ count: 20, todayN: 2, seen: 100 })
  await B.waitForSelector('.journey-banner'); assert.match(await B.textContent('.journey-banner'), /Walking the 7 h 30 min you focused since your last visit/); step('a visit replays the walk since last time ("Walking the 7 h 30 min…")')
  await B.waitForSelector('[data-testid=chapter-pop]', { timeout: 8000 })
  assert.match(await B.textContent('[data-testid=chapter-pop]'), /New chapters \(2\) unlocked/); assert.match(await B.textContent('[data-testid=chapter-pop]'), /The Old Mill/)
  if (SHOT) await B.locator('.journey-map').screenshot({ path: `${SHOT}/journey-chapter.png` })
  step('when the hero arrives, the new chapters pop up (Mirror Lake, The Old Mill)')
  const pop = await B.textContent('[data-testid=chapter-reward]')
  for (const want of [/300 gold/, /300 XP/, /2× Mystery egg/, /2× Random potion/, /3 treats/, /Millstone Gauntlets/]) assert.match(pop, want)
  step('the pop-up shows the Old Mill\'s full reward: 300 gold, 300 XP, 2 eggs, 2 potions, 3 treats and a relic')
  // the reward is real: gold in the header includes every landmark bounty so far (woods 100 + lake 200 + mill 300)
  const shelf = await B.textContent('[data-testid=relic-shelf]'); assert.match(shelf, /3 of 10 · \+2 Strength · \+1 Focus · \+2 Resolve/)
  assert.equal(await B.locator('.relic.found').count(), 3); step('relic shelf: 3 found (Whisper Charm, Fisherman\'s Float, Millstone Gauntlets) and their stat bonus')
  assert.match(await B.textContent('[data-testid=journey-bounty]'), /400 gold.*400 XP.*Owl egg.*Frost potion.*Cloak of the Peaks/); step('"Waiting for you there" previews the Misty Peaks package')
  await B.click('nav button:text("Hero")'); await B.waitForSelector('[data-testid=gold-ledger]')
  const earned = Number((await B.textContent('[data-testid=gold-ledger]')).match(/earned ([\d,]+)/)[1].replace(/,/g, ''))
  assert.ok(earned >= 550 + 600, `gold earned ${earned} should include 550 focus gold + 600 landmark gold`); step(`the bounties really land in the gold balance (earned ${earned})`)
  await B.click('nav button:text("Journey")'); await B.waitForSelector('[data-testid=journey]')
  if (await B.locator('[data-testid=chapter-pop]').count()) await B.click('text=Onward!')
  await B.click('text=Onward!').catch(() => {}); assert.equal(await B.locator('[data-testid=chapter-pop]').count(), 0)
  assert.deepEqual([await state(B, 'mill'), await state(B, 'mountains'), await state(B, 'desert')], ['reached', 'next', 'hidden'])
  assert.match(await B.textContent('[data-testid=journey-next]'), /Next stop: Misty Peaks · 50 min of focus away/)
  assert.match(await B.textContent('[data-testid=journey-next]'), /Today you walked 50 min/); assert.equal(await B.locator('.today-trail').count(), 1)
  step('550 minutes: past the Old Mill, Misty Peaks 50 min away, today\'s 50 min drawn as bright dashes')
  const hero = await B.locator('[data-testid=journey-hero]').getAttribute('transform'); const [x, y] = /translate\(([\d.]+) ([\d.]+)\)/.exec(hero).slice(1).map(Number)
  assert.ok(x > 600 && x < 830 && y > 420 && y < 530, `hero at ${x},${y}`); step(`the hero stands on the road between the Mill and the Peaks (${Math.round(x)}, ${Math.round(y)})`)
  await B.locator('[data-testid=landmark-lake]').click(); await B.waitForSelector('[data-testid=lore-card]')
  assert.match(await B.textContent('[data-testid=lore-card]'), /Chapter 3.*Mirror Lake.*fisherman/s); await B.click('[data-testid=lore-card] button')
  await B.locator('[data-testid=landmark-desert]').click({ force: true }); assert.equal(await B.locator('[data-testid=lore-card]').count(), 0); step('tapping a reached place opens its story; fogged places stay secret')
  if (SHOT) await B.locator('[data-testid=journey]').screenshot({ path: `${SHOT}/journey.png` })
  await B.waitForTimeout(400); await B.reload(); await B.waitForSelector('.timer'); await B.click('nav button:text("Journey")'); await B.waitForSelector('[data-testid=journey]')
  await B.waitForTimeout(600); assert.equal(await B.locator('.journey-banner').count(), 0); assert.equal(await B.locator('[data-testid=chapter-pop]').count(), 0); step('coming back without new focus: no replay, no repeated pop-up')

  // past the Moon Gate (5000 min = 200 sessions): lap 2, the whole map is known
  const C = await open({ count: 204, todayN: 0, seen: 5100 }) // 5100 min = lap 2, 100 min in: past the Woods
  assert.match(await C.textContent('.journey-panel .forest-head'), /Lap 2 ★/); assert.equal(await C.locator('.fog').count(), 0)
  assert.equal(await state(C, 'gate'), 'reached'); assert.match(await C.textContent('[data-testid=journey-next]'), /Next stop: Mirror Lake · 1 h 20 min/); step('after the Moon Gate: Lap 2 ★, no fog, and the road begins again')

  // phone
  const P = await open({ count: 20, todayN: 2, seen: 550 }, { width: 390, height: 844 })
  assert.ok(await P.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)); assert.ok(await P.isVisible('nav button:text("Journey")'))
  if (SHOT) await P.screenshot({ path: `${SHOT}/journey-phone.png`, fullPage: false })
  step('on a phone: six tabs fit, the map fits, nothing scrolls sideways')

  assert.deepEqual(errors, []); await browser.close(); console.log('journey OK')
})().catch((e) => { console.error(e); process.exit(1) })
