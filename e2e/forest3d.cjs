// The 3D forest in a real browser. Needs WebGL, so Chromium is started with software rendering (SwiftShader).
// Also checks the graceful fallback: with WebGL switched off the emoji forest is shown instead, with no errors.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const BASE = process.env.BASE_URL || 'http://localhost:8787'
// A reload can hang while the service worker swaps (the app auto-updates it); one retry keeps the suite from flaking. Also lets the last IndexedDB save land.
const reloadApp = async (page, sel) => { await page.waitForTimeout(600); await page.reload(); try { await page.waitForSelector(sel, { timeout: 8000 }) } catch { await page.reload(); await page.waitForSelector(sel) } }
const step = (n) => console.log('✓', n)
const GL_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl']
const NO_GL_ARGS = ['--disable-webgl', '--disable-3d-apis', '--disable-gpu']
const isNoise = (t) => /GL Driver Message|GPU stall|ReadPixels/.test(t) // software-GL chatter from screenshots, not app errors

// 120 sessions over ~40 days, a few abandoned (withered), with real task names.
const seed = (setKey) => {
  let r = 21; const rnd = () => (r = (r * 1664525 + 1013904223) % 4294967296) / 4294967296
  const now = Date.now(), DAY = 86400000, tz = Intl.DateTimeFormat().resolvedOptions().timeZone
  const tasks = [{ id: 't1', title: 'Write quarterly report', projectId: 'inbox', estimate: 3, priority: 0, dueDate: null, repeat: 'none', completed: false, completedAt: null, createdAt: now - 30 * DAY, updatedAt: now }]
  const sessions = []
  for (let d = 40; d >= 1; d--) for (let k = 0; k < 3; k++) {
    const t = new Date(now - d * DAY); t.setHours(8 + k * 3, 5, 0, 0); const ab = rnd() < 0.08
    sessions.push({ id: `s${d}-${k}`, taskId: 't1', startedAt: t.getTime(), durationMs: (ab ? 9 : rnd() < 0.2 ? 62 : 25) * 60000, status: ab ? 'abandoned' : 'completed', updatedAt: t.getTime() })
  }
  localStorage.setItem('focus-todo-v1', JSON.stringify({ version: 5, state: { projects: [{ id: 'inbox', name: 'Inbox', updatedAt: 0 }], tasks, sessions, unlocks: [], goals: [],
    settings: { focusMin: 25, shortMin: 5, longMin: 15, longEvery: 4, autoStartNext: false, alarm: true, noise: 'off', accent: 'default', alarmSound: 'beep', treeSet: setKey, timeZone: tz },
    activeTaskId: null, mode: 'focus', status: 'idle', endsAt: null, remainingMs: 1500000, resumedAt: null, startedAt: null, focusCount: 0, timerUpdatedAt: 0, prefsUpdatedAt: 0, cursor: 0, dirty: {} } }))
}
const data = (page) => page.evaluate(() => { const c = document.querySelector('.forest3d-canvas'); return c ? { ...c.dataset, w: c.clientWidth, h: c.clientHeight } : null })
const waitDrawn = (page) => page.waitForFunction(() => { const c = document.querySelector('.forest3d-canvas'); return c && Number(c.dataset.triangles) > 0 && Number(c.dataset.trees) > 0 }, null, { timeout: 30000 })

;(async () => {
  // ================= WebGL available =================
  const browser = await chromium.launch({ args: GL_ARGS })
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 }, colorScheme: 'light' })
  const page = await ctx.newPage(); const errors = []
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => (m.type() === 'error') && !isNoise(m.text()) && errors.push(m.text()))
  await page.addInitScript(seed, 'default'); await page.goto(BASE); await page.waitForSelector('.timer')
  await page.click('nav button:text("Forest")'); await waitDrawn(page)

  let d = await data(page)
  const expectedTrees = 40 * 3 // the seed: 40 days x 3 sessions (the app has since moved its data into IndexedDB, so count from the seed)
  assert.equal(Number(d.trees), expectedTrees, 'one tree per session'); assert.ok(Number(d.plants) > 50, 'plants scattered around the trees')
  assert.ok(Number(d.triangles) > 10_000); assert.ok(Number(d.drawCalls) <= 45, `instancing: ${d.drawCalls} draw calls for ${d.trees} trees`)
  assert.ok(d.w >= 800 && d.h >= 400, `the forest is a large hero panel (${d.w}x${d.h})`)
  step(`3D forest draws ${d.trees} trees and ${d.plants} plants (${d.triangles} triangles) in only ${d.drawCalls} draw calls`)
  assert.equal(await page.isVisible('.forest .forest-day'), false); assert.equal(d.engine.startsWith('three.js'), true)

  // drag to rotate (turn auto-rotate off first so only the drag can change the view)
  await page.uncheck('.forest3d-auto input')
  // let the last frame of the spin settle (software GL is slow) before taking the baseline: wait until two reads 400 ms apart agree
  for (let i = 0, last = null; i < 15; i++) { const a = (await data(page)).azimuth; if (a === last) break; last = a; await page.waitForTimeout(400) }
  const box = await page.locator('.forest3d-canvas').boundingBox(); const cx = box.x + box.width / 2, cy = box.y + box.height / 2
  const az0 = Number((await data(page)).azimuth); await page.waitForTimeout(2000)
  // The viewer has inertia (damping), so it may coast one rounding step (0.01 rad) after Rotate is switched off. Real auto-rotation
  // would move about 0.09 rad in these 2 s, so a 0.02 tolerance still catches a view that keeps spinning.
  const azStill = Number((await data(page)).azimuth)
  assert.ok(Math.abs(azStill - az0) <= 0.02, `with Rotate off the view stays still (moved ${Math.abs(azStill - az0).toFixed(2)} rad)`)
  await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + 220, cy, { steps: 12 }); await page.mouse.up(); await page.waitForTimeout(900)
  const az1 = Number((await data(page)).azimuth)
  assert.notEqual(az1, az0, `dragging rotated the forest (${az0} -> ${az1})`)
  step('dragging rotates the view, and it holds still when Rotate is off')

  await page.click('button:text("Reset view")')
  // The camera eases back with damping; slow CI machines (software WebGL) need longer than a fixed wait, so poll until it arrives.
  const deadline = Date.now() + 15000; let az2 = Infinity
  while (Date.now() < deadline) { az2 = Number((await data(page)).azimuth); if (Math.abs(az2 - az0) < 0.08) break; await page.waitForTimeout(250) }
  assert.ok(Math.abs(az2 - az0) < 0.08, `Reset view returns to the starting angle (${az0} -> ${az2})`)
  step('Reset view returns to the starting angle')

  // hover a tree: scan a grid until the ray hits one
  let tip = null
  for (let gy = 0.45; gy < 0.95 && !tip; gy += 0.06) for (let gx = 0.2; gx < 0.8 && !tip; gx += 0.05) {
    await page.mouse.move(box.x + box.width * gx, box.y + box.height * gy); await page.waitForTimeout(40)
    if (await page.isVisible('.forest3d-tip')) tip = await page.textContent('.forest3d-tip')
  }
  assert.ok(tip, 'hovering over a tree shows a tooltip'); assert.match(tip, /min/); assert.match(tip, /Sprout|Pine|Spruce|Cypress|Bamboo|Cactus|Oak|Birch|Acacia|Cherry|Maple|Willow|Palm|Coconut|Baobab|Redwood|Withered/)
  step(`hovering a tree shows its details: "${tip.replace(/\s+/g, ' ').trim()}"`)
  await page.mouse.move(box.x + 5, box.y + 5); await page.waitForTimeout(150)

  // the theme drives day / night
  assert.equal((await data(page)).night, 'false')
  await page.click('.theme-toggle'); await page.waitForFunction(() => document.querySelector('.forest3d-canvas').dataset.night === 'true', null, { timeout: 5000 })
  step('switching to dark mode turns the forest to night')
  await page.click('.theme-toggle')

  // list <-> 3D, remembered
  await page.click('.forest-hero button:text("List")'); await page.waitForSelector('.forest .forest-day')
  assert.equal(await page.locator('.forest3d-canvas').count(), 0)
  await reloadApp(page, '.timer'); await page.click('nav button:text("Forest")'); await page.waitForSelector('.forest .forest-day')
  step('the List view works and is remembered after a reload')
  await page.click('.forest-hero button:text("3D")'); await waitDrawn(page)
  step('and switching back to 3D redraws the forest')

  // the equipped tree set restyles the scene
  assert.equal((await data(page)).set, 'default')
  assert.deepEqual(errors, [], 'console/page errors: ' + JSON.stringify(errors))
  await browser.close()

  // ================= WebGL unavailable: graceful fallback =================
  const b2 = await chromium.launch({ args: NO_GL_ARGS })
  const p2 = await (await b2.newContext({ viewport: { width: 1500, height: 950 } })).newPage(); const errs2 = []
  p2.on('pageerror', (e) => errs2.push(e.message)); p2.on('console', (m) => m.type() === 'error' && !isNoise(m.text()) && errs2.push(m.text()))
  await p2.addInitScript(seed, 'default'); await p2.goto(BASE); await p2.waitForSelector('.timer'); await p2.click('nav button:text("Forest")')
  await p2.waitForSelector('.forest .forest-day', { timeout: 15000 })
  assert.match(await p2.textContent('.forest-hero'), /3D is not available/)
  assert.equal(await p2.locator('.forest-hero .seg').count(), 0, 'no 3D/List switch when 3D cannot work')
  assert.ok((await p2.$$('.forest-hero .tree')).length > 10, 'the emoji forest is shown instead')
  assert.deepEqual(errs2.filter((e) => !/WebGL|webgl/i.test(e)), [], 'no unexpected errors without WebGL: ' + JSON.stringify(errs2))
  step('without WebGL the emoji forest is shown, with an explanation and no errors')
  await b2.close()

  console.log('\n3D FOREST E2E PASSED')
})().catch((e) => { console.error('\n3D FOREST E2E FAILED:', e.message); process.exit(1) })
