import { setTheme, useEffectiveTheme } from '../theme'
import { Icon } from './icons'

// One click flips what you are looking at: light <-> dark. (Settings still offers "match my device".)
export function ThemeToggle() {
  const current = useEffectiveTheme()
  const next = current === 'dark' ? 'light' : 'dark'
  return (
    <button className="theme-toggle" onClick={() => setTheme(next)} aria-label={`Switch to ${next} theme`} title={`Switch to ${next} theme`}>
      <Icon name={current === 'dark' ? 'sun' : 'moon'} size={18} />
    </button>
  )
}
