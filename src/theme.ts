export type Theme = 'system' | 'light' | 'dark'
const KEY = 'focus-todo-theme'

export function getTheme(): Theme {
  try { const v = localStorage.getItem(KEY); if (v === 'light' || v === 'dark') return v } catch { /* storage blocked: fall back to system */ }
  return 'system'
}

// 'system' removes the attribute so the OS preference (prefers-color-scheme) decides.
export function setTheme(t: Theme) {
  try { if (t === 'system') localStorage.removeItem(KEY); else localStorage.setItem(KEY, t) } catch { /* ignore */ }
  applyTheme()
}
export function applyTheme() {
  const t = getTheme()
  if (t === 'system') document.documentElement.removeAttribute('data-theme')
  else document.documentElement.setAttribute('data-theme', t)
}
