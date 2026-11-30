import { API, useAuth } from './auth'
import { findRecord, type RemoteChange, useStore } from './store'
import type { Kind } from './types'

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

async function runOnce() {
  const { token } = useAuth.getState()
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
        const rec = findRecord(st, key)
        if (!rec) continue
        const kind = key.split(':')[0] as Kind
        const { id, updatedAt, deleted, ...data } = rec as typeof rec & { deleted?: boolean }
        changes.push({ kind, id, data, updatedAt, deleted: !!deleted })
        sent.push({ key, updatedAt })
      }

      const res = await fetch(`${API}/sync`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify({ cursor: st.cursor, changes: changes.slice(0, 500) }),
      })
      if (res.status === 401) { useAuth.getState().clear(); return } // token expired/revoked
      if (!res.ok) throw new Error(`sync ${res.status}`)
      const body = (await res.json()) as { cursor: number; hasMore: boolean; changes: RemoteChange[] }

      // Order matters: mark pushed records clean FIRST, so applyRemote adopts the server's
      // canonical copy of them (including any clamped timestamp). Records edited again
      // while the request was in flight stay dirty and keep their local version.
      useStore.getState().markSynced(sent.slice(0, 500))
      useStore.getState().applyRemote(body.changes, body.cursor)
      hasMore = body.hasMore || sent.length > 500
      if (sent.length > 500) again = true // remaining dirty records go in the next round
    }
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
