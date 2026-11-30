import { API, refreshAccess, useAuth } from './auth'
import { useStore } from './store'

export const pushSupported = () => typeof navigator !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

// VAPID public keys travel as URL-safe base64; pushManager.subscribe wants raw bytes.
export function urlBase64ToUint8Array(b64: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4)
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'))
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

async function authed(path: string, init: RequestInit = {}): Promise<Response> {
  const go = (token: string | null) => fetch(`${API}${path}`, {
    ...init, credentials: 'include',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
  })
  const { token, signedIn } = useAuth.getState()
  let res = await go(token ?? (signedIn ? await refreshAccess() : null))
  if (res.status === 401 && signedIn) { const t = await refreshAccess(); if (t) res = await go(t) }
  return res
}

export type PushState = 'unsupported' | 'signed-out' | 'denied' | 'off' | 'on'

export async function getPushState(): Promise<PushState> {
  if (!pushSupported()) return 'unsupported'
  if (!useAuth.getState().signedIn) return 'signed-out'
  if (Notification.permission === 'denied') return 'denied'
  try {
    const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription()
    return sub ? 'on' : 'off'
  } catch { return 'off' }
}

export async function enablePush(): Promise<void> {
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('permission_denied')
  const keyRes = await authed('/push/key')
  if (!keyRes.ok) throw new Error('push_not_configured')
  const { publicKey } = (await keyRes.json()) as { publicKey: string }
  const reg = await navigator.serviceWorker.ready
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) })
  const res = await authed('/push/subscribe', { method: 'POST', body: JSON.stringify(sub.toJSON()) })
  if (!res.ok) { await sub.unsubscribe(); throw new Error('subscribe_failed') }
  scheduleFromState() // a timer may already be running
}

export async function disablePush(): Promise<void> {
  const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription()
  if (!sub) return
  await authed('/push/unsubscribe', { method: 'POST', body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {})
  await sub.unsubscribe()
}

// ---- keep the server's "notify me at T" job in step with the local timer ----
let lastSent: string | null = null // what the server currently has, so we only talk when something changed
let enabled: () => Promise<boolean> = async () => (await getPushState()) === 'on'

export function scheduleFromState() {
  const s = useStore.getState()
  const running = s.status === 'running' && s.endsAt != null && s.mode !== 'stopwatch'
  const want = running ? `${s.endsAt}|${s.mode}` : null
  if (want === lastSent) return
  lastSent = want
  void (async () => {
    if (!(await enabled())) { lastSent = null; return }
    try {
      if (want) {
        const focus = s.mode === 'focus'
        await authed('/push/schedule', { method: 'PUT', body: JSON.stringify({
          fireAt: s.endsAt, title: focus ? 'Focus session done!' : 'Break over!', body: focus ? 'Time for a break.' : 'Ready for the next focus session?',
        }) })
      } else await authed('/push/schedule', { method: 'DELETE' })
    } catch { lastSent = null /* offline: retry on the next change */ }
  })()
}

export function startPushScheduling(isEnabled?: () => Promise<boolean>): () => void {
  if (isEnabled) enabled = isEnabled
  lastSent = null
  let t: ReturnType<typeof setTimeout> | undefined
  const unsub = useStore.subscribe((s, prev) => {
    if (s.status !== prev.status || s.endsAt !== prev.endsAt || s.mode !== prev.mode) { clearTimeout(t); t = setTimeout(scheduleFromState, 400) }
  })
  scheduleFromState()
  return () => { clearTimeout(t); unsub() }
}
