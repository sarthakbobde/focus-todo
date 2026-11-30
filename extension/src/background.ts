import { buildRules, DEFAULT_BLOCKLIST, originOf, validLease } from './rules.js'

const ALARM = 'focus-lease'
const BRIDGE_ID = 'focus-todo-bridge'

interface Config { blocklist: string[]; appOrigin: string }
const getConfig = async (): Promise<Config> => (await chrome.storage.sync.get({ blocklist: DEFAULT_BLOCKLIST, appOrigin: '' })) as Config

// Single source of truth: "are we in a focus lease?" lives in session storage (survives the service worker being
// stopped and restarted, which MV3 does constantly, and is cleared when the browser closes).
async function getLease(): Promise<number | null> {
  const { until } = await chrome.storage.session.get('until')
  return validLease(until, Date.now())
}

// Make the browser's blocking rules match the lease. Idempotent: safe to call from any event, any number of times.
async function reconcile() {
  const [until, cfg, existing] = await Promise.all([getLease(), getConfig(), chrome.declarativeNetRequest.getDynamicRules()])
  const removeRuleIds = existing.map((r) => r.id)
  if (until) {
    await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules: buildRules(cfg.blocklist) })
    await chrome.alarms.create(ALARM, { when: until }) // lease ends -> rules go away even if nothing else happens
  } else {
    if (removeRuleIds.length) await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds })
    await chrome.alarms.clear(ALARM)
  }
}

// Inject the bridge script into the user's Focus Todo origin only (least privilege: no content script on other sites).
async function registerBridge() {
  const { appOrigin } = await getConfig()
  await chrome.scripting.unregisterContentScripts({ ids: [BRIDGE_ID] }).catch(() => {})
  if (!appOrigin) return
  try {
    await chrome.scripting.registerContentScripts([{ id: BRIDGE_ID, matches: [`${appOrigin}/*`], js: ['content.js'], runAt: 'document_start', persistAcrossSessions: true }])
    await chrome.storage.local.set({ bridgeError: '' })
  } catch (e) { await chrome.storage.local.set({ bridgeError: String(e) }) } // e.g. host permission not granted yet
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  void (async () => {
    const cfg = await getConfig()
    // Only our own content script, running on the configured app origin, may start a blocking window.
    const fromApp = sender.id === chrome.runtime.id && !!cfg.appOrigin && originOf(sender.url) === cfg.appOrigin
    if (!fromApp || !msg || msg.type !== 'focus') { sendResponse({ ok: false }); return }
    const until = validLease(msg.until, Date.now()) // null = "not focusing": clears blocking
    if (until) await chrome.storage.session.set({ until }); else await chrome.storage.session.remove('until')
    await reconcile()
    sendResponse({ ok: true, blocking: !!until })
  })()
  return true // keep the channel open for the async response
})

chrome.alarms.onAlarm.addListener((a) => { if (a.name === ALARM) void reconcile() })
chrome.runtime.onStartup.addListener(() => { void reconcile(); void registerBridge() })
chrome.runtime.onInstalled.addListener(() => { void reconcile(); void registerBridge() })
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'sync') return
  void reconcile() // blocklist changed mid-session: apply it now
  if (changes.appOrigin) void registerBridge()
})
