// Browser check of the service worker's push handling and the settings toggle, on the production build.
//
// What this does NOT cover: real delivery (needs Google/Mozilla push servers) and the browser's own notification UI
// (headless Chromium cannot be granted the notification permission). Instead we inject push events with the devtools
// protocol and spy on showNotification INSIDE the real service worker, so the handler code that runs when a real
// push arrives is exercised for real and its exact output is asserted.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const BASE = process.env.BASE_URL || 'http://localhost:8787'
const step = (n) => console.log('✓', n)

;(async () => {
  const browser = await chromium.launch()
  const ctx = await browser.newContext()
  const page = await ctx.newPage(); const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  // Headless Chromium reports Notification.permission === 'denied' and cannot be granted it. For the toggle test we
  // emulate a normal browser's "not asked yet" state; everything else about the page is real.
  const realDenied = process.env.REAL_PERMISSION === '1'
  if (!realDenied) await page.addInitScript(() => {
    Object.defineProperty(Notification, 'permission', { get: () => 'default', configurable: true })
    Notification.requestPermission = async () => 'granted'
  })

  await page.goto(BASE)
  await page.evaluate(() => navigator.serviceWorker.ready)
  let sw = ctx.serviceWorkers()[0]
  for (let i = 0; i < 40 && !sw; i++) { await page.waitForTimeout(100); sw = ctx.serviceWorkers()[0] }
  assert.ok(sw, 'service worker visible to the test'); assert.match(sw.url(), /\/sw\.js$/)
  step('custom service worker (src/sw.ts) installed and active')

  await sw.evaluate(() => { // spy: record what the handler asks the browser to show
    globalThis.__shown = []
    self.registration.showNotification = (title, opts) => { globalThis.__shown.push({ title, ...opts }); return Promise.resolve() }
  })
  const cdp = await ctx.newCDPSession(page); let regs = []
  cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => { regs = e.registrations })
  await cdp.send('ServiceWorker.enable')
  for (let i = 0; i < 40 && !regs.length; i++) await page.waitForTimeout(100)
  assert.ok(regs.length, 'registration visible to devtools')
  const push = (data) => cdp.send('ServiceWorker.deliverPushMessage', { origin: BASE, registrationId: regs[0].registrationId, data })
  const shown = async (count) => { for (let i = 0; i < 50; i++) { const s = await sw.evaluate(() => globalThis.__shown); if (s.length >= count) return s; await page.waitForTimeout(100) } return sw.evaluate(() => globalThis.__shown) }

  await push(JSON.stringify({ title: 'Focus session done!', body: 'Time for a break.' }))
  let s = await shown(1)
  assert.equal(s.length, 1)
  assert.equal(s[0].title, 'Focus session done!'); assert.equal(s[0].body, 'Time for a break.')
  assert.equal(s[0].tag, 'timer', 'tag matches the in-page notification so the browser shows ONE alert, not two')
  assert.equal(s[0].icon, '/icon.svg'); assert.deepEqual(s[0].data, { url: '/' })
  step('push → showNotification with the server\'s title/body, shared tag "timer", icon and click target')

  await push(JSON.stringify({ title: 'Break over!', body: 'Ready?' }))
  s = await shown(2)
  assert.equal(s[1].title, 'Break over!'); assert.equal(s[1].tag, 'timer')
  step('a second push uses the same tag, so the browser replaces the previous alert instead of stacking')

  await push('this is not json')
  s = await shown(3)
  assert.equal(s[2].title, 'Focus Todo'); assert.equal(s[2].body, '')
  step('malformed payload: default notification is still shown (Chrome would otherwise show a generic one); worker does not crash')

  await push(JSON.stringify({ body: 'no title' }))
  s = await shown(4)
  assert.equal(s[3].title, 'Focus Todo'); assert.equal(s[3].body, 'no title')
  step('missing title falls back to the app name')

  // ---- settings toggle ----
  await page.click('nav button:text("settings")')
  assert.match(await page.textContent('body'), /Sign in to get a notification when a session ends/)
  step('toggle explains it needs an account when signed out')

  await page.fill('input[type=email]', `push-${Date.now()}@example.com`); await page.fill('input[type=password]', 'password123')
  await page.click('button:text("Register")'); await page.waitForFunction(() => document.body.innerText.includes('Synced '))
  if (realDenied) {
    await page.waitForFunction(() => /blocked for this site/.test(document.body.innerText))
    assert.equal(await page.locator('label:has-text("blocked for this site") input').isDisabled(), true)
    step('with permission denied the toggle is disabled and explains how it is blocked')
  } else {
    await page.waitForFunction(() => /Notify me when a session ends/.test(document.body.innerText))
    const cb = page.locator('label:has-text("Notify me when a session ends") input')
    assert.equal(await cb.isDisabled(), false); assert.equal(await cb.isChecked(), false)
    step('after sign-in the toggle is enabled and off')
    const keyReq = page.waitForRequest((r) => r.url().endsWith('/push/key'))
    await cb.click(); const kr = await keyReq
    assert.match(kr.headers()['authorization'] || '', /^Bearer /)
    step('turning it on fetches the VAPID key from the server with the access token')
    await page.waitForFunction(() => /Could not change notification settings/.test(document.body.innerText), null, { timeout: 8000 })
    assert.equal(await cb.isChecked(), false)
    step('headless Chromium has no push service, so subscribing fails: the UI reports it cleanly and stays off')
  }

  assert.deepEqual(errors, [], 'uncaught page errors: ' + JSON.stringify(errors))
  await browser.close(); console.log('\nPUSH E2E PASSED')
})().catch((e) => { console.error('\nPUSH E2E FAILED:', e.message); process.exit(1) })
