// Runs only on the user's Focus Todo origin (registered dynamically by the background worker).
// It relays the page's "I am focusing until T" lease to the extension. It trusts nothing it cannot verify here,
// and the background worker re-validates everything again (sender origin, lease value).
window.addEventListener('message', (e: MessageEvent) => {
  if (e.source !== window || e.origin !== location.origin) return // only messages posted by this very page
  const d = e.data as { source?: string; type?: string; until?: unknown } | null
  if (!d || d.source !== 'focus-todo' || d.type !== 'focus') return
  chrome.runtime.sendMessage({ type: 'focus', until: d.until }).catch(() => {})
})
