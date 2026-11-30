import { create } from 'zustand'
import { persist } from 'zustand/middleware'

// Same-origin in production (the server serves the PWA); the dev server runs elsewhere.
export const API: string = import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? 'http://localhost:8787' : '')

interface AuthState {
  // The access token lives in memory only: short-lived, and gone on reload. A page reload gets a new one
  // from the httpOnly refresh cookie, which JavaScript can never read (so XSS cannot exfiltrate a long-lived credential).
  token: string | null
  email: string | null
  signedIn: boolean // persisted hint: "there should be a refresh cookie"
  status: 'idle' | 'syncing' | 'error' | 'offline'
  lastSyncedAt: number | null
  setSession: (token: string, email: string) => void
  clear: () => void
}

export const useAuth = create<AuthState>()(
  persist(
    (set) => ({
      token: null, email: null, signedIn: false, status: 'idle', lastSyncedAt: null,
      setSession: (token, email) => set({ token, email, signedIn: true }),
      clear: () => set({ token: null, email: null, signedIn: false, status: 'idle', lastSyncedAt: null }),
    }),
    { name: 'focus-todo-auth', version: 2, partialize: (s) => ({ email: s.email, signedIn: s.signedIn }), migrate: () => ({ email: null, signedIn: false }) as never },
  ),
)

export async function authenticate(mode: 'login' | 'register', email: string, password: string) {
  const res = await fetch(`${API}/auth/${mode}`, {
    method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password }),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error ?? 'request_failed')
  return body.token as string
}

let refreshing: Promise<string | null> | null = null

// Trades the refresh cookie for a new access token. Concurrent callers share one request (the server
// rotates the cookie on each use, so two simultaneous refreshes would race). Returns null when the session
// is gone (and signs out locally, keeping the user's data) or when the network is down (stay signed in, retry later).
export function refreshAccess(): Promise<string | null> {
  refreshing ??= (async () => {
    try {
      const res = await fetch(`${API}/auth/refresh`, { method: 'POST', credentials: 'include' })
      if (res.ok) {
        const { token } = (await res.json()) as { token: string }
        useAuth.setState({ token })
        return token
      }
      if (res.status === 401) useAuth.getState().clear()
      return null
    } catch { return null } finally { refreshing = null }
  })()
  return refreshing
}

export async function logout() {
  try { await fetch(`${API}/auth/logout`, { method: 'POST', credentials: 'include' }) } catch { /* offline: cookie expires on its own */ }
  useAuth.getState().clear()
}
