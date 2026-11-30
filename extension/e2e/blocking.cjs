// Real-browser test of the site blocker: Chromium + the unpacked extension (TEST manifest) + the production PWA.
// "Distracting site" = http://distraction.localhost:<port> (Chrome resolves *.localhost to 127.0.0.1).
const { chromium } = require('playwright')
const http = require('node:http')
const assert = require('node:assert/strict')
const path = require('node:path')

const APP = process.env.BASE_URL || 'http://localhost:8787'
const EXT = path.resolve(__dirname, '../dist')
const step = (n) => console.log('✓', n)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

;(async () => {
  const site = http.createServer((req, res) => { res.setHeader('content-type', 'text/html'); res.end('<title>DISTRACTION</title><h1>feed</h1>') })
  await new Promise((r) => site.listen(0, '127.0.0.1', r))
  const DISTRACT = `http://distraction.localhost:${site.address().port}/`

  const ctx = await chromium.launchPersistentContext('', { channel: 'chromium', headless: true, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--no-sandbox'] })
  let sw = ctx.serviceWorkers()[0] || (await ctx.waitForEvent('serviceworker', { timeout: 10000 }))
  const extId = new URL(sw.url()).host
  const rules = () => sw.evaluate(async () => (await chrome.declarativeNetRequest.getDynamicRules()).map((r) => r.condition.urlFilter))
  const waitRules = async (pred, ms = 6000) => { for (let t = 0; t < ms; t += 150) { const r = await rules(); if (pred(r)) return r; await sleep(150) } return rules() }
  const goto = async (page, url) => { await page.goto(url, { waitUntil: 'commit' }).catch(() => {}); await page.waitForLoadState('domcontentloaded').catch(() => {}); return page.url() }

  // ---- configure through the real options page ----
  const opts = await ctx.newPage(); await opts.goto(`chrome-extension://${extId}/options.html`)
  await opts.fill('#appOrigin', new URL(APP).origin)
  await opts.fill('#blocklist', 'distraction.localhost\nhttps://www.Reddit.com/r/all\n*\nnotadomain')
  await opts.click('#save'); await opts.waitForSelector('#status.bad')
  assert.match(await opts.textContent('#status'), /not valid domains: \*, notadomain/)
  step('options page refuses invalid entries ("*", "notadomain") and says which')
  await opts.fill('#blocklist', 'distraction.localhost\nhttps://www.Reddit.com/r/all')
  await opts.click('#save'); await opts.waitForSelector('#status.good')
  assert.equal(await opts.inputValue('#blocklist'), 'distraction.localhost\nreddit.com')
  step('options page normalises pasted URLs (https://www.Reddit.com/r/all → reddit.com) and saves')

  for (let i = 0; i < 40; i++) { if ((await sw.evaluate(() => chrome.scripting.getRegisteredContentScripts())).length) break; await sleep(150) }
  assert.equal((await sw.evaluate(() => chrome.scripting.getRegisteredContentScripts())).length, 1)
  step('bridge content script registered for the app origin only')

  // ---- before focus: nothing is blocked ----
  const tab = await ctx.newPage()
  assert.match(await goto(tab, DISTRACT), /distraction\.localhost/); assert.equal(await tab.title(), 'DISTRACTION')
  assert.deepEqual(await rules(), [])
  step('before a focus session the distracting site loads normally')

  // ---- focus in the real PWA ----
  const app = await ctx.newPage(); await app.goto(APP); await app.waitForSelector('button:text("Start")')
  await app.click('button:text("Start")')
  const r = await waitRules((x) => x.length === 2)
  assert.deepEqual([...r].sort(), ['||distraction.localhost^', '||reddit.com^'])
  step('starting a focus session in the PWA installs the blocking rules')

  const landed = await goto(tab, DISTRACT)
  assert.ok(landed.startsWith(`chrome-extension://${extId}/blocked.html`), `redirected to the blocked page, got ${landed}`)
  assert.match(await tab.textContent('body'), /Stay focused/)
  step('navigating to the distracting site during focus lands on the "Stay focused" page')

  const sub = await opts.evaluate(async (u) => { try { const r = await fetch(u); return `${r.status} ${(await r.text()).slice(0, 60)}` } catch (e) { return 'ERR ' + e.message } }, DISTRACT + 'api')
  assert.match(sub, /^200 .*DISTRACTION/, 'a background request still gets the real response, not the blocked page: ' + sub)
  step('only top-level page loads are blocked; embeds and background requests are untouched')

  // ---- pause lifts it ----
  await app.click('button:text("Pause")')
  await waitRules((x) => x.length === 0)
  assert.equal(await goto(tab, DISTRACT), DISTRACT); assert.equal(await tab.title(), 'DISTRACTION')
  step('pausing the timer unblocks the site immediately')

  // ---- breaks are never blocked ----
  await app.click('button:text("Reset")'); await app.click('button:text("Skip")') // -> short break
  assert.match(await app.textContent('.timer .mode'), /Short break/)
  await app.click('button:text("Start")'); await sleep(1500)
  assert.deepEqual(await rules(), []); assert.equal(await goto(tab, DISTRACT), DISTRACT)
  step('during a break nothing is blocked')
  await app.click('button:text("Reset")')

  // ---- lease expiry: the failure mode where the tab dies mid-focus ----
  await app.evaluate(() => window.postMessage({ source: 'focus-todo', type: 'focus', until: Date.now() + 4000 }, location.origin))
  await waitRules((x) => x.length === 2)
  const t0 = Date.now(); await waitRules((x) => x.length === 0, 15000)
  assert.deepEqual(await rules(), [])
  step(`an unrenewed lease expires on its own (${((Date.now() - t0) / 1000).toFixed(1)} s after install): sites cannot stay blocked forever`)

  // ---- security ----
  const far = await app.evaluate(() => { window.postMessage({ source: 'focus-todo', type: 'focus', until: Date.now() + 24 * 3600_000 }, location.origin) })
  await waitRules((x) => x.length === 2)
  const stored = await sw.evaluate(async () => (await chrome.storage.session.get('until')).until)
  assert.ok(stored <= Date.now() + 10 * 60_000 + 1000, 'lease capped at 10 minutes even if the page asks for a day')
  step('a page asking to block for 24 h is capped at 10 minutes')
  await app.evaluate(() => window.postMessage({ source: 'focus-todo', type: 'focus', until: null }, location.origin))
  await waitRules((x) => x.length === 0)

  const reply = await opts.evaluate(() => chrome.runtime.sendMessage({ type: 'focus', until: Date.now() + 60000 }))
  assert.deepEqual(reply, { ok: false }); assert.deepEqual(await rules(), [])
  step('a message from anywhere other than the app origin (here: the extension\'s own page) is refused')

  await app.evaluate(() => window.postMessage({ source: 'not-us', type: 'focus', until: Date.now() + 60000 }, location.origin))
  await app.evaluate(() => window.postMessage({ source: 'focus-todo', type: 'focus', until: 'tomorrow' }, location.origin))
  await sleep(800); assert.deepEqual(await rules(), [])
  step('malformed or foreign messages are ignored')

  await ctx.close(); site.close(); console.log('\nEXTENSION E2E PASSED')
})().catch((e) => { console.error('\nEXTENSION E2E FAILED:', e.stack || e.message); process.exit(1) })
