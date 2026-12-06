// End-to-end check of the real stack: production server + built PWA + real browser, two "devices".
// Usage: BASE_URL=http://localhost:8787 node e2e/two-devices.cjs   (scripts/e2e.sh starts everything for you)
// Requires the `playwright` package and a Chromium browser.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')

const BASE = process.env.BASE_URL || 'http://localhost:8787'
const EMAIL = `e2e-${Date.now()}@example.com`, PASSWORD = 'password123'
const ACCESS_TTL_MS = Number(process.env.ACCESS_TTL_SECONDS || 0) * 1000

const synced = (p) => p.waitForFunction(() => document.body.innerText.includes('Synced '))
const tab = (p, name) => p.click(`nav button:text("${name}")`)
const titles = (p) => p.$$eval('li .title', (e) => e.map((x) => x.textContent))
async function syncNow(p) { const on = await p.$eval('nav button.on', (e) => e.textContent); await tab(p, 'settings'); await p.click('button:text("Sync now")'); await synced(p); await tab(p, on) }
async function auth(p, mode) { await tab(p, 'settings'); await p.fill('input[type=email]', EMAIL); await p.fill('input[type=password]', PASSWORD); await p.click(`button:text("${mode}")`); await synced(p); await tab(p, 'tasks') }
const step = (n) => console.log('✓', n)

;(async () => {
  const browser = await chromium.launch()
  const mk = async () => { const ctx = await browser.newContext(); const p = await ctx.newPage(); p.errors = []
    p.on('pageerror', (e) => p.errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && p.errors.push(m.text())); p.refreshCalls = 0
    p.on('request', (r) => r.url().endsWith('/auth/refresh') && p.refreshCalls++); return { ctx, p } }
  const A = await mk(), B = await mk()

  await A.p.goto(BASE); await B.p.goto(BASE)
  await A.p.fill('input[placeholder="Add a task…"]', 'Write report'); await A.p.click('button:text("Add")')
  await A.p.fill('input[placeholder="Add a task…"]', 'Buy milk'); await A.p.click('button:text("Add")')
  await auth(A.p, 'Register'); step('A registered; tasks created while signed out were uploaded')

  // --- cookie hardening, observed from the browser ---
  const rt = (await A.ctx.cookies()).find((c) => c.name === 'rt')
  assert.ok(rt, 'refresh cookie set')
  assert.equal(rt.httpOnly, true); assert.equal(rt.sameSite, 'Strict'); assert.equal(rt.path, '/auth')
  if (process.env.EXPECT_SECURE === '1') assert.equal(rt.secure, true)
  assert.ok(!(await A.p.evaluate(() => document.cookie)).includes('rt='), 'JS must not see the refresh cookie')
  assert.ok(!(await A.p.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(sessionStorage))).includes('eyJ'), 'no JWT in web storage')
  step('refresh cookie is httpOnly + SameSite=Strict + path=/auth, invisible to JS; no token in web storage')

  // --- session survives a reload (in-memory token is gone, cookie brings it back) ---
  const before = A.p.refreshCalls
  await A.p.reload(); await A.p.waitForSelector('li .title'); await syncNow(A.p)
  assert.ok(A.p.refreshCalls > before, 'reload must trade the cookie for a new access token')
  step('reload keeps the session via the refresh cookie')

  // --- access token expiry is invisible to the user ---
  if (ACCESS_TTL_MS) {
    await A.p.waitForTimeout(ACCESS_TTL_MS + 1500)
    const r0 = A.p.refreshCalls
    await A.p.fill('input[placeholder="Add a task…"]', 'After expiry'); await A.p.click('button:text("Add")')
    await syncNow(A.p)
    assert.ok(A.p.refreshCalls > r0, 'expired token should trigger exactly one transparent refresh')
    step('expired access token refreshed transparently; edit synced')
  }

  // --- second device ---
  await auth(B.p, 'Sign in')
  const seen = await titles(B.p); assert.ok(seen.includes('Write report') && seen.includes('Buy milk'), `B sees A's tasks: ${seen}`)
  step('B signed in and received A\'s tasks')

  await B.ctx.setOffline(true)
  await B.p.click('li:has-text("Write report") input[type=checkbox]'); await B.p.click('li:has-text("Buy milk") button[aria-label=Delete]')
  await B.ctx.setOffline(false); await syncNow(B.p); await syncNow(A.p)
  assert.ok(!(await titles(A.p)).includes('Buy milk')); await A.p.check('.show-done input'); await A.p.waitForSelector('li:has-text("Write report")'); assert.ok(await A.p.$eval('li:has-text("Write report") input', (e) => e.checked))
  step('B\'s offline edits (complete + delete) reached A after reconnecting')

  // --- logout really ends the session server-side ---
  const stolen = (await B.ctx.cookies()).find((c) => c.name === 'rt').value
  await tab(B.p, 'settings'); await B.p.click('button:text("Sign out")'); await tab(B.p, 'tasks')
  assert.deepEqual(await titles(B.p), [], 'local data wiped on sign out')
  const replay = await fetch(`${BASE}/auth/refresh`, { method: 'POST', headers: { cookie: `rt=${stolen}` } })
  assert.equal(replay.status, 401, 'a copied refresh token must be dead after logout')
  step('sign out wipes local data and revokes the refresh token server-side')

  // The 401 from the deliberately short-lived access token is expected (Chrome logs every failed fetch).
  // Anything else, above all a Content-Security-Policy violation, is a real failure.
  for (const [n, d] of [['A', A], ['B', B]]) {
    const unexpected = d.p.errors.filter((e) => !(ACCESS_TTL_MS && /status of 401/.test(e)))
    assert.deepEqual(unexpected, [], `${n} console/page errors: ${JSON.stringify(unexpected)}`)
    assert.ok(!d.p.errors.some((e) => /Content Security Policy/i.test(e)), `${n}: CSP violation`)
  }
  step('no unexpected console errors or CSP violations on either device')
  await browser.close()
  console.log('\nE2E PASSED')
})().catch((e) => { console.error('\nE2E FAILED:', e.message); process.exit(1) })
