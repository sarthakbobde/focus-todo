import { del, get, set } from 'idb-keyval'
import type { StateStorage } from 'zustand/middleware'

// IndexedDB instead of localStorage: async (never blocks the UI thread) and effectively
// unbounded vs ~5 MB. We still persist one JSON blob, which is fine at MVP scale
// (writes happen on user actions, not on timer ticks). If histories grow to tens of
// thousands of sessions, move to per-record tables (Dexie) so a write touches one row.
const hasIdb = typeof indexedDB !== 'undefined'
const memory = new Map<string, string>() // tests / environments without IndexedDB

export const appStorage: StateStorage = {
  async getItem(name) {
    if (!hasIdb) return memory.get(name) ?? null
    const v = await get<string>(name)
    if (v != null) return v
    // One-time migration of data written by the localStorage-based versions.
    try {
      const legacy = localStorage.getItem(name)
      if (legacy != null) {
        await set(name, legacy) // copy first; only delete the old copy once the new one is safe
        localStorage.removeItem(name)
        return legacy
      }
    } catch { /* localStorage unavailable: nothing to migrate */ }
    return null
  },
  async setItem(name, value) {
    if (!hasIdb) memory.set(name, value)
    else await set(name, value)
  },
  async removeItem(name) {
    if (!hasIdb) memory.delete(name)
    else await del(name)
  },
}

// Browsers may delete a site's data when the disk runs low, unless the site was granted "persistent" storage.
/** true / false, or null when the browser cannot say. */
export async function storageProtected(): Promise<boolean | null> {
  try { return typeof navigator !== 'undefined' && navigator.storage?.persisted ? await navigator.storage.persisted() : null } catch { return null }
}
/** Asks the browser to keep this site's data. Chrome grants it silently to installed or frequently used apps. */
export async function protectStorage(): Promise<boolean> {
  try { return typeof navigator !== 'undefined' && navigator.storage?.persist ? await navigator.storage.persist() : false } catch { return false }
}
