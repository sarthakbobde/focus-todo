import { useSyncExternalStore } from 'react'

export type Theme = 'system' | 'light' | 'dark'
const KEY = 'focus-todo-theme'
const listeners = new Set<() => void>()

export function getTheme(): Theme {
  try { const v = localStorage.getItem(KEY); if (v === 'light' || v === 'dark') return v } catch { /* storage blocked: fall back to system */ }
  return 'system'
}

// 'system' removes the attribute so the OS preference (prefers-color-scheme) decides.
export function setTheme(t: Theme) {
  try { if (t === 'system') localStorage.removeItem(KEY); else localStorage.setItem(KEY, t) } catch { /* ignore */ }
  applyTheme()
  listeners.forEach((l) => l()) // keep every control that shows the theme (header toggle, Settings) in step
}
export function applyTheme() {
  const t = getTheme()
  if (t === 'system') document.documentElement.removeAttribute('data-theme')
  else document.documentElement.setAttribute('data-theme', t)
}

const darkQuery = () => (typeof matchMedia === 'undefined' ? null : matchMedia('(prefers-color-scheme: dark)'))

/** What the user actually sees right now: an explicit choice, or the device preference. */
export function effectiveTheme(t: Theme = getTheme()): 'light' | 'dark' {
  return t === 'system' ? (darkQuery()?.matches ? 'dark' : 'light') : t
}

function subscribe(cb: () => void) {
  listeners.add(cb)
  const mq = darkQuery()
  mq?.addEventListener('change', cb) // the device switched (e.g. sunset) while we follow it
  return () => { listeners.delete(cb); mq?.removeEventListener('change', cb) }
}

export const useTheme = () => useSyncExternalStore(subscribe, getTheme, () => 'system' as Theme)
export const useEffectiveTheme = () => useSyncExternalStore(subscribe, () => effectiveTheme(), () => 'light' as const)

// ---- accent colour (an unlockable). The key is remembered so the page paints in it immediately on load. ----
const ACCENT_KEY = 'focus-todo-accent'
export function applyAccent(key: string) {
  const el = document.documentElement
  if (!key || key === 'default') el.removeAttribute('data-accent'); else el.setAttribute('data-accent', key)
  try { if (!key || key === 'default') localStorage.removeItem(ACCENT_KEY); else localStorage.setItem(ACCENT_KEY, key) } catch { /* ignore */ }
}
export function applyStoredAccent() {
  try { const k = localStorage.getItem(ACCENT_KEY); if (k) document.documentElement.setAttribute('data-accent', k) } catch { /* ignore */ }
}

// ---- browser / installed-app title bar. It follows the timer's colour (accent for focus, green for a break, ...). ----
export function applyBarColour(mode: string) {
  const css = getComputedStyle(document.documentElement)
  const colour = mode === 'short' ? css.getPropertyValue('--break') : mode === 'long' ? css.getPropertyValue('--long') : mode === 'stopwatch' ? '#7c5cdb' : css.getPropertyValue('--focus')
  let m = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (!m) { m = document.createElement('meta'); m.name = 'theme-color'; document.head.appendChild(m) }
  m.content = colour.trim() || '#e5484d'
}
