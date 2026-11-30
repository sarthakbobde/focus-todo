import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export const API = import.meta.env.VITE_API_URL ?? 'http://localhost:8787'

interface AuthState {
  token: string | null
  email: string | null
  status: 'idle' | 'syncing' | 'error' | 'offline'
  lastSyncedAt: number | null
  setSession: (token: string, email: string) => void
  clear: () => void
}

export const useAuth = create<AuthState>()(
  persist(
    (set) => ({
      token: null, email: null, status: 'idle', lastSyncedAt: null,
      setSession: (token, email) => set({ token, email }),
      clear: () => set({ token: null, email: null, status: 'idle', lastSyncedAt: null }),
    }),
    // Only persist identity; status is runtime-only.
    { name: 'focus-todo-auth', partialize: (s) => ({ token: s.token, email: s.email }) },
  ),
)

export async function authenticate(mode: 'login' | 'register', email: string, password: string) {
  const res = await fetch(`${API}/auth/${mode}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password }),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error ?? 'request_failed')
  return body.token as string
}
