// The tall grass (Journey tab), in a real browser, played like a person would: open a rustling patch, throw orbs,
// see a catch or an escape, pay gold for better orbs, pick a lead, watch an evolution, and win a gym badge.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const BASE = process.env.BASE_URL || 'http://localhost:8787'
const SHOT = process.env.SHOT_DIR
const step = (n) => console.log('✓', n)
const num = (t) => Number(String(t).replace(/[^\d]/g, ''))

// 60 sessions of 25 min, one a day, the last ones in the past 3 days (so their critters still wait in the grass).
// `thrown`: orb records already made for the first N encounters (an Ultra Orb each), so the party has grown-up critters.
const seed = ({ thrown, evoSeen }) => {
  if (sessionStorage.getItem('seeded')) return
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone, DAY = 86400000, sod = new Date(); sod.setHours(0, 0, 0, 0)
  const sessions = []
  for (let i = 0; i < 60; i++) { const t = sod.getTime() - (60 - i) * DAY + 10 * 3600000; sessions.push({ id: `w${i}`, taskId: null, startedAt: t, durationMs: 25 * 60000, status: 'completed', updatedAt: t }) }
  const unlocks = []
  for (let i = 0; i < thrown; i++) unlocks.push({ id: `wild:w${i}`, cost: 120, updatedAt: sessions[i].startedAt + 26 * 60000 })
  localStorage.setItem('focus-todo-v1', JSON.stringify({ version: 5, state: { projects: [{ id: 'inbox', name: 'Inbox', updatedAt: 0 }], tasks: [], sessions, unlocks, goals: [],
    settings: { focusMin: 25, shortMin: 5, longMin: 15, longEvery: 4, autoStartNext: false, alarm: true, noise: 'off', accent: 'default', alarmSound: 'beep', treeSet: 'default', timeZone: tz },
    activeTaskId: null, mode: 'focus', status: 'idle', endsAt: null, remainingMs: 1500000, resumedAt: null, startedAt: null, focusCount: 0, timerUpdatedAt: 0, prefsUpdatedAt: 0, cursor: 0, dirty: {} } }))
  localStorage.setItem('focus-todo-journey-seen', '999999')
  if (evoSeen) localStorage.setItem('focus-todo-evolutions-seen', JSON.stringify(evoSeen))
  sessionStorage.setItem('seeded', '1')
}

;(async () => {
  const browser = await chromium.launch(); const errors = []
  const open = async (opts, viewport = { width: 1400, height: 950 }) => {
    const ctx = await browser.newContext({ viewport }); const p = await ctx.newPage()
    p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    await p.addInitScript(seed, opts); await p.goto(BASE); await p.waitForSelector('.timer')
    await p.click('nav button:text("Journey")'); await p.waitForSelector('[data-testid=wilds]'); return p
  }
  const gold = async (p) => num(await p.textContent('.chip-gold b'))

  // ---- A: nothing thrown yet. The last 3 days of sessions rustle in the grass; older ones have run off.
  const A = await open({ thrown: 0 })
  const patches = await A.locator('[data-testid=grass-patch]').count()
  assert.ok(patches >= 2 && patches <= 4, `patches ${patches}`); step(`the last three days of focus left ${patches} rustling patches in the tall grass`)
  assert.equal(await A.locator('[data-testid=starter-pick]').count(), 1); step('a new trainer is offered a starter partner')

  // Open a patch: the handheld-style screen, the critter's name and level, then the orb menu with the odds
  await A.locator('[data-testid=grass-patch]').first().click()
  await A.waitForSelector('[data-testid=encounter]')
  await A.waitForFunction(() => /appeared!/.test(document.querySelector('[data-testid=enc-text]')?.textContent ?? ''))
  const title = await A.getAttribute('[data-testid=encounter]', 'aria-label'); step(`the encounter opens: "${await A.textContent('[data-testid=enc-text]')}" (${title})`)
  if (SHOT) await A.screenshot({ path: `${SHOT}/wilds-encounter.png` })
  await A.waitForSelector('[data-testid=orb-focus]')
  const odds = await A.textContent('[data-testid=orb-focus]'); assert.match(odds, /Focus Orb.*free.*\d+%/)
  const ultraOdds = num((await A.textContent('[data-testid=orb-ultra]')).match(/(\d+)%/)[1]), focusOdds = num(odds.match(/(\d+)%/)[1])
  assert.ok(ultraOdds > focusOdds, 'ultra orb is better'); step(`orb menu shows the odds: Focus ${focusOdds}% (free), Ultra ${ultraOdds}% (120 gold)`)

  // Throw Ultra Orbs until one holds; each costs 120 gold, a broken-free critter is gone for good
  const before = await gold(A); let caught = 0, thrownN = 0
  for (let i = 0; i < patches && !caught; i++) {
    if (i > 0) { await A.locator('[data-testid=grass-patch]').first().click(); await A.waitForSelector('[data-testid=orb-ultra]') }
    await A.click('[data-testid=orb-ultra]'); thrownN++
    await A.waitForSelector('[data-testid=enc-done]', { timeout: 10000 })
    const result = await A.textContent('[data-testid=enc-text]')
    await A.waitForFunction(() => /Gotcha!|broke free/.test(document.querySelector('[data-testid=enc-text]').textContent))
    const r = await A.textContent('[data-testid=enc-text]'); void result
    if (/Gotcha/.test(r)) caught++
    if (SHOT && i === 0) await A.screenshot({ path: `${SHOT}/wilds-result.png` })
    step(`throw ${i + 1}: "${r.replace('▼', '').trim()}"`)
    await A.click('[data-testid=enc-done]'); await A.waitForSelector('[data-testid=encounter]', { state: 'detached' })
  }
  assert.equal(await gold(A), before - 120 * thrownN); step(`each Ultra Orb cost 120 gold (${before} → ${await gold(A)})`)
  assert.equal(await A.locator('[data-testid=grass-patch]').count(), patches - thrownN); step('thrown-at patches leave the grass')
  if (caught) {
    assert.equal(await A.locator('[data-testid=critter]').count(), 1); assert.match(await A.textContent('[data-testid=critter]'), /★ Lead/)
    step(`the caught critter joins the party as lead: ${(await A.textContent('[data-testid=critter] .cc-name')).trim()}`)
  }
  await A.reload(); await A.click('nav button:text("Journey")'); await A.waitForSelector('[data-testid=wilds]')
  assert.equal(await A.locator('[data-testid=critter]').count(), caught); assert.equal(await A.locator('[data-testid=grass-patch]').count(), patches - thrownN); step('party and grass survive a reload')

  // ---- B: twenty Ultra Orbs thrown long ago: the caught critters have grown with every session since, and some evolved
  const evoSeen = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`w${i}`, 0]))
  const B = await open({ thrown: 20, evoSeen })
  await B.waitForSelector('[data-testid=evolution]', { timeout: 8000 })
  assert.match(await B.textContent('[data-testid=evolution]'), /is evolving!/); step(`evolution plays: "${(await B.textContent('[data-testid=evolution] .enc-text')).trim()}"`)
  if (SHOT) await B.screenshot({ path: `${SHOT}/wilds-evolve.png` })
  await B.waitForSelector('[data-testid=evo-done]', { timeout: 6000 }); assert.match(await B.textContent('[data-testid=evolution]'), /evolved into/)
  let evos = 0; while (await B.locator('[data-testid=evo-done]').count()) { await B.click('[data-testid=evo-done]'); evos++; await B.waitForTimeout(150); if (await B.locator('[data-testid=evolution]').count()) await B.waitForSelector('[data-testid=evo-done]', { timeout: 6000 }) }
  step(`${evos} evolution(s) watched, each only once`)
  const party = await B.locator('[data-testid=critter]').count(); assert.ok(party >= 3, `party ${party}`)
  const levels = (await B.locator('[data-testid=critter] .cc-lv').allTextContents()).map(num); assert.ok(Math.max(...levels) >= 16, `levels ${levels}`)
  step(`party of ${party}; they grew with the focus since their catch (levels ${levels.join(', ')})`)
  await B.reload(); await B.click('nav button:text("Journey")'); await B.waitForSelector('[data-testid=wilds]'); await B.waitForTimeout(500)
  assert.equal(await B.locator('[data-testid=evolution]').count(), 0); step('evolutions do not replay after a reload')

  assert.equal(await B.locator('[data-testid=journey-follower]').count(), 1); step('the lead critter walks behind the hero on the map')
  // Lead + dex
  await B.locator('[data-testid=critter] .cc-lead').last().click()
  assert.match(await B.locator('[data-testid=critter]').last().textContent(), /★ Lead/); step('"Make lead" moves the star')
  await B.click('[role=tab]:has-text("Critterdex")'); const got = await B.locator('.dex-cell.got').count(), seen = await B.locator('.dex-cell.seen').count()
  assert.ok(got >= 3 && seen >= 1, `dex ${got}/${seen}`); step(`Critterdex: ${got} caught, ${seen} seen as silhouettes, the rest "?"`)

  // Gyms: in order; the first one is beatable with a grown lead
  await B.click('[role=tab]:has-text("Gyms")')
  assert.match(await B.textContent('[data-testid=gym-lake]'), /Earn the Sprout Badge first/)
  const pickStrong = async () => { // make the strongest critter lead
    await B.click('[role=tab]:has-text("Party")'); const lv = (await B.locator('[data-testid=critter] .cc-lv').allTextContents()).map(num), i = lv.indexOf(Math.max(...lv))
    const btn = B.locator('[data-testid=critter]').nth(i).locator('.cc-lead'); if (await btn.count()) await btn.click()
    await B.click('[role=tab]:has-text("Gyms")')
  }
  await pickStrong()
  const g0 = await gold(B)
  await B.click('[data-testid=gym-woods] button.primary'); await B.waitForSelector('[data-testid=gym-fight]')
  if (SHOT) await B.screenshot({ path: `${SHOT}/wilds-gym.png` })
  await B.waitForSelector('[data-testid=gym-done]', { timeout: 10000 }); assert.match(await B.textContent('[data-testid=gym-fight]'), /You beat Fern! You earned the Sprout Badge and 🪙 300 gold/)
  await B.click('[data-testid=gym-done]')
  assert.match(await B.textContent('[data-testid=gym-woods]'), /Badge ✓/); assert.equal(await gold(B), g0 + 300); step('beating Fern earns the Sprout Badge and her 300 gold purse')
  assert.doesNotMatch(await B.textContent('[data-testid=gym-lake]'), /Sprout Badge first/); step('the next gym opens up')

  // ---- S: pick a starter, then it battles a wild critter for you before the throw
  const S = await open({ thrown: 0 })
  if (SHOT) await S.locator('[data-testid=starter-pick]').screenshot({ path: `${SHOT}/wilds-starter.png` })
  await S.click('[data-testid=starter-cinder]'); await S.click('[data-testid=starter-confirm]')
  await S.waitForSelector('[data-testid=critter]'); assert.match(await S.textContent('[data-testid=critter]'), /Cindrop.*Lv5.*★ Lead/s); step('picked Cindrop: it joins at Lv5 as lead')
  await S.locator('[data-testid=grass-patch]').first().click(); await S.waitForSelector('[data-testid=move-1]')
  assert.equal(await S.locator('[data-testid=my-critter]').count(), 1); step(`your partner is sent out: "${(await S.textContent('[data-testid=enc-text]')).replace('▼', '').trim()}"`)
  const odds0 = num((await S.textContent('[data-testid=orb-focus]')).match(/(\d+)%/)[1])
  let hp = 100, turns = 0
  while (hp > 1 && turns < 12 && await S.isEnabled('[data-testid=move-0]')) {
    await S.click(`[data-testid=move-${turns % 2}]`); turns++
    await S.waitForFunction(() => !document.querySelector('[data-testid=move-0]') || document.querySelector('[data-testid=move-0]').closest('.enc-box') && document.querySelector('[data-testid=orb-focus]'), null, { timeout: 8000 })
    await S.waitForSelector('[data-testid=orb-focus]', { timeout: 8000 })
    const nhp = Number(await S.getAttribute('[data-testid=foe-hp]', 'data-hp')); assert.ok(nhp < hp, `hp ${hp} -> ${nhp}`); hp = nhp
    if (turns === 2 && SHOT) await S.screenshot({ path: `${SHOT}/wilds-battle.png` })
  }
  const odds1 = num((await S.textContent('[data-testid=orb-focus]')).match(/(\d+)%/)[1])
  assert.ok(odds1 > odds0, `odds ${odds0} -> ${odds1}`); step(`${turns} turns wore it down to ${hp}% HP; the free orb's odds rose ${odds0}% → ${odds1}%`)
  await S.click('[data-testid=orb-focus]'); await S.waitForSelector('[data-testid=enc-done]', { timeout: 10000 })
  step(`throw: "${(await S.textContent('[data-testid=enc-text]')).replace('▼', '').trim()}"`)
  await S.waitForTimeout(400) // the store writes to IndexedDB (idb-keyval) asynchronously
  const rec = await S.evaluate(() => new Promise((ok, bad) => { const r = indexedDB.open('keyval-store'); r.onerror = bad; r.onsuccess = () => { const q = r.result.transaction('keyval').objectStore('keyval').get('focus-todo-v1'); q.onsuccess = () => ok(JSON.parse(q.result).state.unlocks.map((u) => u.id).filter((id) => id.startsWith('weak:'))) } }))
  assert.equal(rec.length, 1); assert.match(rec[0], new RegExp(`:${hp}$`)); step(`the worn-down HP is saved with the throw (${rec[0]}), so the result is the same on every device`)
  await S.click('[data-testid=enc-done]')
  await S.click('nav button:text("Hero")'); await S.waitForSelector('[data-testid=partner]')
  assert.match(await S.textContent('[data-testid=partner]'), /Cindrop/); await S.click('[data-testid=partner]'); assert.match(await S.textContent('[data-testid=partner]'), /\*/); step('the partner shows on the Hero tab and reacts when petted')
  if (SHOT) await S.locator('.hero-top').screenshot({ path: `${SHOT}/wilds-hero-partner.png` })
  await S.goto(BASE)
  await S.waitForSelector('[data-testid=arena-partner]'); step('the partner fights beside the hero in the arena')
  if (SHOT) await S.locator('[data-testid=arena]').screenshot({ path: `${SHOT}/wilds-arena.png` })

  // ---- phone: the battle screen fits
  const P = await open({ thrown: 0 }, { width: 390, height: 844 })
  await P.click('[data-testid=starter-puddle]'); await P.click('[data-testid=starter-confirm]')
  await P.locator('[data-testid=grass-patch]').first().click(); await P.waitForSelector('[data-testid=move-0]')
  const box = await P.locator('.encounter').boundingBox(); assert.ok(box.x >= 0 && box.x + box.width <= 390, JSON.stringify(box))
  assert.equal(await P.evaluate(() => document.documentElement.scrollWidth), 390); step('on a phone the encounter screen fits and nothing scrolls sideways')
  if (SHOT) await P.screenshot({ path: `${SHOT}/wilds-phone.png` })

  assert.deepEqual(errors, []); step('no errors in the console')
  await browser.close(); console.log('wilds OK')
})().catch((e) => { console.error(e); process.exit(1) })
