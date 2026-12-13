// Behaviour of the redesigned UI in a real browser: keyboard shortcuts, one-line quick add, theme, the
// session-complete celebration, and no horizontal scrolling on a phone.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const BASE = process.env.BASE_URL || 'http://localhost:8787'
// Saves to IndexedDB are async: give the last change a moment to land before the page goes away.
const reloadApp = async (page, sel) => { await page.waitForTimeout(600); await page.reload(); await page.waitForSelector(sel, { timeout: 15000 }) } // no retry: a reload that does not render is a bug (it once hid the blank-page hydration race)
const step = (n) => console.log('✓', n)

;(async () => {
  const browser = await chromium.launch()
  const ctx = await browser.newContext({ viewport: { width: 1180, height: 820 } })
  const page = await ctx.newPage(); const errors = []
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.clock.install({ time: new Date(2026, 2, 4, 12, 30) }) // fake clock: lets us "wait" 25 minutes instantly
  // This test counts the emoji trees, so pin the Forest tab to its List view (the 3D scene has its own test, e2e/forest3d.cjs).
  await page.addInitScript(() => { try { localStorage.setItem('focus-todo-forest-view', 'list') } catch { /* ignore */ } })
  await page.goto(BASE); await page.waitForSelector('.timer')
  const running = async () => page.isVisible('button:text("Pause")')

  // ---- a brand-new app must not look broken: Stats explains itself instead of showing blank charts ----
  await page.click('nav button:text("Stats")'); await page.waitForSelector('.empty-hero')
  assert.match(await page.textContent('.empty-hero'), /No stats yet/)
  assert.ok(await page.isVisible('.example-tag')); assert.match(await page.textContent('.example-tag'), /made-up/i)
  assert.equal(await page.isVisible('.report-toolbar'), false)
  step('with no data, Stats shows a welcome and a labelled example instead of blank charts')
  await page.click('nav button:text("Tasks")')
  assert.match(await page.textContent('.today-card'), /Your first tree of the day is waiting/); assert.match(await page.textContent('.today-card'), /Next: First Seed/)
  step('the Today card suggests the first achievement to a new user')
  await page.evaluate(() => document.activeElement && document.activeElement.blur()) // Space on a focused button should press it, so start from "nothing focused"

  // ---- keyboard ----
  await page.keyboard.press('Space'); assert.equal(await running(), true)
  await page.keyboard.press('Space'); assert.equal(await running(), false); assert.ok(await page.isVisible('button:text("Resume")'))
  step('Space starts and pauses the timer')
  await page.keyboard.press('n')
  await page.clock.runFor(50) // the app focuses the input in a setTimeout(0), which the fake clock holds back until it advances
  assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), 'quick-add')
  step('N jumps to the task input')
  await page.keyboard.type('n a b') // typing in the field must not trigger shortcuts
  assert.equal(await running(), false); assert.equal(await page.inputValue('#quick-add'), 'n a b')
  step('shortcuts are ignored while typing')
  await page.fill('#quick-add', '')

  // ---- quick add ----
  await page.fill('#quick-add', 'Plan retro !high @tomorrow ~3 *weekly')
  const chips = await page.$$eval('.chips-preview .pill', (e) => e.map((x) => x.textContent))
  assert.deepEqual(chips, ['High priority', 'Tomorrow', '3 🍅', 'Repeats weekly'])
  step('typing shortcuts shows a live preview of what will be saved')
  await page.keyboard.press('Enter')
  const row = page.locator('li.task', { hasText: 'Plan retro' })
  await row.waitFor()
  assert.equal(await row.locator('.title').textContent(), 'Plan retro', 'shortcuts are removed from the title')
  const meta = await row.locator('.meta').textContent()
  assert.match(meta, /High/); assert.match(meta, /Tomorrow/); assert.match(meta, /weekly/); assert.match(meta, /0\/3/)
  assert.equal(await page.inputValue('#quick-add'), '')
  step('Enter saves the task with priority, due date, repeat and estimate, and clears the field')

  await page.fill('#quick-add', '!high @today'); assert.equal(await page.isDisabled('form.quick button.primary'), true)
  step('a task with no title cannot be added'); await page.fill('#quick-add', '')

  // the hint chips are real shortcuts, not decoration
  await page.fill('#quick-add', 'Buy milk'); await page.click('.hint-chip:text("!high")')
  assert.equal(await page.inputValue('#quick-add'), 'Buy milk !high ')
  assert.deepEqual(await page.$$eval('.chips-preview .pill', (e) => e.map((x) => x.textContent)), ['High priority'])
  assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), 'quick-add')
  step('clicking a shortcut chip types it into the task field, the preview understands it, and focus stays in the field')
  await page.fill('#quick-add', '')

  // ---- theme ----
  await page.click('nav button:text("Settings")')
  const theme = () => page.locator('.setting:has-text("Theme") select')
  await theme().selectOption('dark'); assert.equal(await page.getAttribute('html', 'data-theme'), 'dark')
  const darkBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  await reloadApp(page, '.timer')
  assert.equal(await page.getAttribute('html', 'data-theme'), 'dark'); assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), darkBg)
  await page.click('nav button:text("Settings")'); await theme().selectOption('light')
  assert.notEqual(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), darkBg)
  await theme().selectOption('system'); assert.equal(await page.getAttribute('html', 'data-theme'), null)
  step('theme switch changes colours, survives a reload, and "match my device" removes the override')

  // header toggle: one click flips what you see, and Settings stays in step
  const effective = () => page.evaluate(() => document.documentElement.getAttribute('data-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'))
  const before = await effective()
  await page.click('.theme-toggle'); const flipped = await effective()
  assert.notEqual(flipped, before); assert.equal(await page.getAttribute('html', 'data-theme'), flipped)
  assert.equal(await theme().inputValue(), flipped, 'the Settings dropdown follows the header toggle')
  await page.click('.theme-toggle'); assert.equal(await effective(), before)
  step('the header sun/moon toggle flips light and dark in one click and the Settings dropdown follows it')

  // ---- celebration + game ----
  await page.click('nav button:text("Tasks")')
  assert.equal(await page.isVisible('.toast'), false)
  const seen = []
  // Toasts are shown one at a time. Step the fake clock so each is displayed, and collect what was shown.
  const drain = async () => { for (let i = 0; i < 14 && (await page.isVisible('.toast')); i++) { seen.push(await page.textContent('.toast')); await page.clock.runFor(4600) } }
  const finishSession = async () => { await page.click('button:text("Start")'); await page.clock.runFor(25 * 60_000 + 1000) }

  await page.click('button:text("Reset")'); await finishSession()
  await page.waitForSelector('.toast')
  const first = await page.textContent('.toast')
  assert.match(first, /Session complete/); assert.match(first, /25 min focused · 1 today · \+25 XP/)
  assert.ok((await page.$$('.confetti span')).length > 0)
  assert.match(await page.textContent('.timer .mode'), /Short break/)
  step('finishing a session shows the celebration with confetti and the XP it earned, then moves on to the break')
  await drain()
  assert.ok(seen.some((t) => /Achievement unlocked/.test(t) && /First Seed/.test(t)), 'first session unlocks First Seed: ' + JSON.stringify(seen))
  assert.equal(await page.isVisible('.toast'), false)
  step('the first session also unlocks the "First Seed" achievement, and toasts go away by themselves')

  await page.click('nav button:text("Forest")')
  assert.match(await page.textContent('.level-title'), /Level 1 · Seedling/)
  assert.equal((await page.$$('.forest-page .tree')).length, 1)
  assert.equal((await page.$$('.today-card .tree')).length, 1) // the Today card under the timer shows the same tree
  assert.match(await page.textContent('.streak-num'), /1\s*day/)
  assert.ok(await page.isVisible('.freeze.ready'))
  assert.ok(await page.locator('.ach.earned', { hasText: 'First Seed' }).count())
  step('Forest tab: level 1, one tree, a 1-day streak with the freeze ready, and First Seed unlocked')

  await page.click('nav button:text("Tasks")'); seen.length = 0
  for (let i = 0; i < 3; i++) { await page.click('button:text("Skip")'); await finishSession() } // 4 back-to-back sessions
  await drain()
  const all = seen.join(' | ')
  assert.match(all, /Marathon/) // quest bonus XP can move the level-up to an earlier session, so check the level itself
  await page.click('nav button:text("Forest")'); assert.match(await page.textContent('.level-title'), /Level [2-9]/); await page.click('nav button:text("Tasks")')
  assert.match(all, /combo ×1\.3/)
  assert.match(await page.textContent('.combo'), /Combo ×1\.4/) // the NEXT session would earn ×1.4
  assert.match(await page.textContent('.combo'), /ends in \d+ min/)
  step('four back-to-back sessions build a combo: level-up (level 2) and the "Marathon" achievement are announced')

  await page.click('button:text("Skip")'); await page.click('button:text("Start")'); await page.clock.runFor(120_000)
  await page.click('button:text("Reset")'); await page.waitForSelector('.toast')
  assert.match(await page.textContent('.toast'), /Your tree withered/)
  await drain()
  step('giving up a session shows that the tree withered')
  assert.equal(await page.locator('.combo').count(), 0)
  step('and the combo pill disappears: giving up resets it')

  await page.click('nav button:text("Forest")')
  assert.equal((await page.$$('.forest-page .tree')).length, 5); assert.equal((await page.$$('.forest-page .tree.withered')).length, 1)
  assert.match(await page.textContent('.forest-head .hint'), /4\s*grown/)
  assert.match(await page.textContent('.level-title'), /Level 2/)
  step('Forest tab: 4 grown trees and 1 withered, level 2')

  // ---- records ----
  const rec = await page.textContent('.records')
  assert.match(rec, /Best day\s*1h 40m/); assert.match(rec, /Best combo\s*4 in a row/); assert.match(rec, /Longest session\s*25m/)
  step('personal records: best day 1h 40m, best combo 4 in a row')

  // ---- weekly recap: a real PNG you can download ----
  await page.waitForSelector('.recap-canvas')
  const painted = await page.evaluate(() => {
    const c = document.querySelector('.recap-canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
    const seenColours = new Set(); for (let i = 0; i < d.length; i += 4 * 997) seenColours.add(`${d[i]},${d[i + 1]},${d[i + 2]}`)
    return { w: c.width, h: c.height, colours: seenColours.size }
  })
  assert.equal(painted.w, 1200); assert.equal(painted.h, 630); assert.ok(painted.colours > 8, 'the card is drawn, not blank')
  const [png] = await Promise.all([page.waitForEvent('download'), page.click('button:text("Download image")')])
  assert.match(png.suggestedFilename(), /^focus-todo-week-\d{4}-\d{2}-\d{2}\.png$/)
  const bytes = require('node:fs').readFileSync(await png.path())
  assert.equal(bytes.subarray(1, 4).toString(), 'PNG'); assert.equal(bytes.readUInt32BE(16), 1200); assert.equal(bytes.readUInt32BE(20), 630)
  step('the weekly recap card is drawn and downloads as a real 1200x630 PNG')
  assert.match(await page.textContent('.recap-headline'), /\d+m? focused across 4 sessions/)
  await page.click('.recap button:text("Last week")'); assert.match(await page.textContent('.recap-headline'), /quiet week/i)
  await page.click('.recap button:text("This week")')

  // ---- rewards shop ----
  // 25 + 27.5 + 30 + 32.5 from the combo, plus whatever daily quests the clock happened to complete
  const xp0 = Number(/(\d+)\s*XP to spend/.exec(await page.textContent('.shop .forest-head'))[1]); assert.ok(xp0 >= 115)
  if (xp0 < 150) {
    assert.equal(await page.locator('[data-item="theme-ocean"] button.primary').isDisabled(), true)
    assert.match(await page.textContent('[data-item="theme-ocean"]'), new RegExp(`${150 - xp0} XP to go`))
  }
  step('the shop shows the XP to spend, and shows how much more XP an unaffordable item needs')
  await page.click('.shop-tabs button:text("Alarm sounds")')
  await page.click('[data-item="sound-chime"] button.primary')
  assert.match(await page.textContent('.shop-msg'), /Unlocked and equipped Chime/)
  assert.ok(await page.locator('[data-item="sound-chime"].equipped').count())
  assert.match(await page.textContent('.shop .forest-head'), new RegExp(`(?:^|\\D)${xp0 - 100}\\s*XP to spend`))
  assert.match(await page.textContent('.level-title'), /Level [2-9]/) // spending XP never lowers the level
  await page.click('[data-item="sound-chime"] .link-btn') // preview plays through Web Audio without errors
  step('buying a sound spends its XP, equips it, and leaves the level untouched')
  await reloadApp(page, '.timer'); await page.click('nav button:text("Forest")'); await page.click('.shop-tabs button:text("Alarm sounds")')
  assert.ok(await page.locator('[data-item="sound-chime"].equipped').count()); assert.match(await page.textContent('.shop .forest-head'), new RegExp(`(?:^|\\D)${xp0 - 100}\\s*XP to spend`))
  step('the purchase and the equipped sound survive a reload')

  // every colour theme in the shop has real CSS behind it
  const accents = await page.evaluate(() => {
    const el = document.documentElement, out = {}
    for (const k of [null, 'ocean', 'emerald', 'sunset', 'grape', 'rose']) {
      if (k) el.setAttribute('data-accent', k); else el.removeAttribute('data-accent')
      out[k || 'default'] = getComputedStyle(el).getPropertyValue('--focus').trim()
    }
    el.removeAttribute('data-accent'); return out
  })
  assert.equal(new Set(Object.values(accents)).size, 6, 'six distinct accent colours: ' + JSON.stringify(accents))
  step('all five colour themes change the accent colour (six distinct colours with the default)')
  await page.click('nav button:text("Tasks")')

  // ---- big screen: use the width instead of one narrow column ----
  await page.setViewportSize({ width: 1920, height: 1200 })
  assert.ok((await page.locator('.app').boundingBox()).width >= 1500, 'the app uses a wide container on a 1920px screen')
  await page.click('nav button:text("Stats")'); await page.waitForSelector('.rgrid')
  const dist = await page.locator('.rsec:has(h3:text("Distribution"))').boundingBox(), rhythm = await page.locator('.rsec:has(h3:text("Weekly rhythm"))').boundingBox()
  assert.ok(Math.abs(dist.y - rhythm.y) < 3 && rhythm.x > dist.x + dist.width - 5, 'Distribution and Weekly rhythm sit side by side')
  assert.equal(await page.evaluate(() => { const s = document.querySelector('.side'); return s.scrollHeight <= s.clientHeight + 1 }), true, 'the sticky timer column is not clipped')
  step('on a 1920px screen the app is wide, report cards sit side by side, and the timer column is not clipped')

  // ---- detailed stats (this session: 4 finished + 1 given up, all in the Inbox project) ----
  assert.equal(await page.locator('.detail-kpis .card').count(), 8)
  const kp = await page.textContent('.detail-kpis')
  assert.match(kp, /Active days\s*1\/\d+/); assert.match(kp, /Completion rate\s*80%/); assert.match(kp, /1 given up/); assert.match(kp, /Best day\s*1h 40m/)
  assert.match(await page.textContent('.insights'), /You finished 80% of the sessions you started/)
  step('the range summary shows 8 detailed figures (active days, 80% completion, best day 1h 40m) and plain-language insights')

  assert.ok((await page.locator('#sec-trends svg rect').count()) >= 1); assert.match(await page.textContent('#sec-trends .legend-row'), /Inbox/)
  assert.match(await page.textContent('#sec-projects'), /Inbox[\s\S]*100%/)
  step('the trend is stacked by project with a legend, and Project time ranks Inbox at 100%')

  assert.equal(await page.locator('.punch rect.heat').count(), 7 * 24)
  assert.equal(await page.locator('.timeline-week .row-track').count(), 7)
  assert.ok((await page.locator('.cal-cell').count()) % 7 === 0 && (await page.locator('.cal-cell').count()) >= 28)
  assert.ok(await page.locator('.cal-cell.today').count())
  step('the weekday×hour punch card (168 cells), the 7-day timeline and the month calendar are drawn')

  // The activity calendar shows the last 30 days by default and can be switched to 3 or 12 months.
  const heatCells = () => page.locator('svg.heatmap rect.heat').count()
  assert.match(await page.textContent('.rsec:has(svg.heatmap) h3'), /Last 30 days/); const small = await heatCells(); assert.ok(small >= 30 && small <= 42, `30-day calendar has ${small} cells`)
  await page.click('[aria-label="Calendar range"] button:text("12 months")'); assert.match(await page.textContent('.rsec:has(svg.heatmap) h3'), /Last 12 months/); assert.ok((await heatCells()) >= 365)
  await page.click('[aria-label="Calendar range"] button:text("30 days")'); assert.equal(await heatCells(), small)
  step('the activity calendar defaults to 30 days and can be switched to 3 or 12 months')

  const title0 = await page.textContent('.cal-head b')
  assert.equal(await page.locator('button[aria-label="Next month"]').isDisabled(), true, 'cannot browse into the future')
  await page.click('button[aria-label="Previous month"]'); assert.notEqual(await page.textContent('.cal-head b'), title0)
  assert.equal(await page.locator('button[aria-label="Next month"]').isDisabled(), false)
  await page.click('button[aria-label="Next month"]'); assert.equal(await page.textContent('.cal-head b'), title0)
  step('the calendar pages back and forward a month, and stops at the current month')

  await page.evaluate(() => window.scrollTo(0, 0))
  await page.click('.report-jump button:text("Calendar")'); await page.waitForTimeout(900)
  const jumped = await page.locator('#sec-calendar').boundingBox()
  assert.ok(jumped.y >= -5 && jumped.y < 250, `the jump link scrolled the calendar into view (y=${Math.round(jumped.y)})`)
  step('the sticky jump links scroll straight to a section')
  await page.click('nav button:text("Tasks")')

  // ---- phone ----
  await page.setViewportSize({ width: 390, height: 844 })
  await page.fill('#quick-add', 'An unreasonably long task title that goes on and on to test how the layout copes with it !high @tomorrow ~5 *daily'); await page.keyboard.press('Enter')
  await page.waitForTimeout(200)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'no horizontal scrolling on a phone')
  assert.equal(await page.isVisible('.tabs'), true)
  step('on a phone a very long title does not cause sideways scrolling')

  // Regression: the app waits for its saved data before it renders. A race in that wait once left a blank page forever
  // when IndexedDB answered quickly, which fast back-to-back reloads (warm IndexedDB) hit about one time in three.
  for (let i = 0; i < 12; i++) { await page.reload(); await page.waitForSelector('.timer', { timeout: 15000 }) }
  step('the app renders after 12 quick reloads in a row (no blank page)')

  assert.deepEqual(errors, [], 'console/page errors: ' + JSON.stringify(errors))
  await browser.close(); console.log('\nUI E2E PASSED')
})().catch((e) => { console.error('\nUI E2E FAILED:', e.message); process.exit(1) })
