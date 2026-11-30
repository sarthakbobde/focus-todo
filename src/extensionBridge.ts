import { useStore } from './store'

// Tells the optional Chrome extension (site blocker) "this tab is focusing until T".
// It is a short LEASE, renewed while focusing, instead of a plain on/off flag: if this tab is closed or the app
// crashes, the lease simply runs out and the extension unblocks every site by itself.
export const LEASE_MS = 60_000
export const RENEW_MS = 20_000

export type FocusMessage = { source: 'focus-todo'; type: 'focus'; until: number | null }

export function startExtensionBridge(): () => void {
  let focusingBefore = false
  const send = () => {
    const s = useStore.getState()
    const focusing = s.status === 'running' && (s.mode === 'focus' || s.mode === 'stopwatch') // breaks are never blocked
    const now = Date.now()
    const until = focusing ? Math.min(s.endsAt ?? Infinity, now + LEASE_MS) : null
    if (!focusing && !focusingBefore) return // idle and was idle: nothing to say
    focusingBefore = focusing
    const msg: FocusMessage = { source: 'focus-todo', type: 'focus', until }
    window.postMessage(msg, window.location.origin) // same-origin only; a content script on this page relays it
  }
  const unsub = useStore.subscribe((s, prev) => {
    if (s.status !== prev.status || s.mode !== prev.mode || s.endsAt !== prev.endsAt) send()
  })
  const timer = setInterval(send, RENEW_MS)
  send()
  return () => { clearInterval(timer); unsub() }
}
