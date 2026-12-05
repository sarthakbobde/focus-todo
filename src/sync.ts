import { API, refreshAccess, useAuth } from './auth'
import { type RemoteChange, findRecord, serialize, useStore } from './store'

let inFlight: Promise<void> | null = null
let again = false

// Only one sync runs at a time. A call during a run schedules exactly one follow-up,
// so edits made mid-request are never lost and requests never pile up.
export function syncNow(): Promise<void> {
  if (inFlight) { again = true; return inFlight }
  inFlight = (async () => {
    try {
      do { again = false; await runOnce() } while (again)
    } finally { inFlight = null }
  })()
  return inFlight
}

async function getToken(): Promise<string | null> {
  const { token, signedIn } = useAuth.getState()
  return token ?? (signedIn ? refreshAccess() : null) // after a reload we only hold the cookie
}

type SyncBody = { cursor: number; hasMore: boolean; changes: RemoteChange[] }

async function post(token: string, cursor: number, changes: RemoteChange[]) {
  return fetch(`${API}/sync`, {
    method: 'POST', credentials: 'include',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ cursor, changes }),
  })
}

async function runOnce() {
  let token = await getToken()
  if (!token) return
  useAuth.setState({ status: 'syncing' })

  try {
    let hasMore = true
    let first = true
    while (hasMore) {
      const st = useStore.getState()
      // Push dirty records only on the first page; later pages are pull-only.
      const keys = first ? Object.keys(st.dirty) : []
      first = false
      const sent: { key: string; updatedAt: number }[] = []
      const changes: RemoteChange[] = []
      for (const key of keys) {
        const change = serialize(st, key)
        if (!change) { // nothing to send: either the record is gone or it is sample data, which stays on this device; drop the mark
          const rec = findRecord(st, key)
          if (rec && (rec as { demo?: boolean }).demo) sent.push({ key, updatedAt: rec.updatedAt })
          continue
        }
        changes.push(change)
        sent.push({ key, updatedAt: change.updatedAt })
      }
      const batch = changes.slice(0, 500)

      let res = await post(token, st.cursor, batch)
      if (res.status === 401) { // access token expired (they last 15 minutes): refresh once, retry once
        const fresh = await refreshAccess()
        if (!fresh) { useAuth.setState({ status: 'idle' }); return }
        token = fresh
        res = await post(token, st.cursor, batch)
        if (res.status === 401) { useAuth.getState().clear(); return }
      }
      if (res.status === 409) {
        // We were offline longer than the server keeps deletion records, so we may have missed deletes.
        // Re-pull everything from cursor 0, then drop local records the server no longer has.
        useStore.getState().beginResync()
        first = true
        continue
      }
      if (!res.ok) throw new Error(`sync ${res.status}`)
      const body = (await res.json()) as SyncBody

      // Order matters: mark pushed records clean FIRST, so applyRemote adopts the server's
      // canonical copy of them (including any clamped timestamp). Records edited again
      // while the request was in flight stay dirty and keep their local version.
      useStore.getState().markSynced(sent.slice(0, 500))
      useStore.getState().applyRemote(body.changes, body.cursor)
      hasMore = body.hasMore || sent.length > 500
      if (sent.length > 500) again = true // remaining dirty records go in the next round
    }
    if (useStore.getState().resync) useStore.getState().finishResync()
    useAuth.setState({ status: 'idle', lastSyncedAt: Date.now() })
  } catch {
    // Network failure is normal for a local-first app: dirty stays set, we retry later.
    useAuth.setState({ status: navigator.onLine ? 'error' : 'offline' })
  }
}

// Triggers: local edits (debounced), reconnect, tab focus, and a slow heartbeat.
export function startSync() {
  let timer: ReturnType<typeof setTimeout> | undefined
  const kick = () => { clearTimeout(timer); timer = setTimeout(syncNow, 1500) }

  const unsubStore = useStore.subscribe((s, prev) => { if (s.dirty !== prev.dirty && Object.keys(s.dirty).length) kick() })
  const unsubAuth = useAuth.subscribe((s, prev) => { if (s.token && !prev.token) syncNow() })
  const onVisible = () => { if (document.visibilityState === 'visible') syncNow() }
  window.addEventListener('online', syncNow)
  document.addEventListener('visibilitychange', onVisible)
  const heartbeat = setInterval(syncNow, 60_000)
  syncNow()

  return () => {
    clearTimeout(timer); clearInterval(heartbeat); unsubStore(); unsubAuth()
    window.removeEventListener('online', syncNow)
    document.removeEventListener('visibilitychange', onVisible)
  }
}
