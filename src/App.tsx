import { useEffect, useMemo, useState } from 'react'
import { Celebration } from './components/Celebration'
import { Icon } from './components/icons'
import { Reports } from './components/reports/Reports'
import { Settings } from './components/Settings'
import { Tasks } from './components/Tasks'
import { Timer } from './components/Timer'
import { kpi, streaks, type Data } from './reports/compute'
import { startExtensionBridge } from './extensionBridge'
import { startPushScheduling } from './push'
import { useStore } from './store'
import { startSync } from './sync'
import { dayKey } from './time'
import './App.css'

// Storage is async (IndexedDB), so the store starts empty and fills in a moment later.
// Rendering or syncing before hydration would show/push an empty state.
function useHydrated() {
  const [ok, setOk] = useState(useStore.persist.hasHydrated())
  useEffect(() => useStore.persist.onFinishHydration(() => setOk(true)), [])
  return ok
}

type Tab = 'tasks' | 'stats' | 'settings'
const TABS: { id: Tab; label: string; icon: 'tasks' | 'chart' | 'settings' }[] = [
  { id: 'tasks', label: 'Tasks', icon: 'tasks' }, { id: 'stats', label: 'Stats', icon: 'chart' }, { id: 'settings', label: 'Settings', icon: 'settings' },
]

// Today's progress and streak, always visible: the cheapest motivation there is.
function Header() {
  const sessions = useStore((s) => s.sessions)
  const tasks = useStore((s) => s.tasks)
  const projects = useStore((s) => s.projects)
  const goal = useStore((s) => s.goals.find((g) => g.id === 'daily' && !g.deleted))
  const tz = useStore((s) => s.settings.timeZone)
  const today = dayKey(Date.now(), tz)
  const { todayK, streak } = useMemo(() => {
    const data: Data = { sessions, tasks, projects }
    return { todayK: kpi(data, tz, { from: today, to: today }), streak: streaks(data, tz, today, goal).current }
  }, [sessions, tasks, projects, tz, today, goal])
  const value = goal?.metric === 'minutes' ? todayK.focusMin : todayK.pomodoros
  const pct = goal && goal.target > 0 ? Math.min(100, (value / goal.target) * 100) : null

  return (
    <header className="topbar">
      <div className="brand"><span className="logo">🍅</span> Focus Todo</div>
      <div className="stats-chips">
        <span className="chip-stat" title="Focus sessions completed today">
          {pct !== null ? <>Today <b>{Math.round(value)}/{goal!.target}</b></> : <><b>{todayK.pomodoros}</b> today</>}
          {pct !== null && <span className="mini-meter" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${pct}%` }} /></span>}
        </span>
        <span className={`chip-stat ${streak > 0 ? 'hot' : ''}`} title="Consecutive days reaching your goal (or any focus if no goal is set)">
          <Icon name="flame" size={15} /> <b>{streak}</b> day{streak === 1 ? '' : 's'}
        </span>
      </div>
    </header>
  )
}

// Keyboard: Space = start/pause, N = new task. Ignored while typing, and never hijacks browser/OS combos.
function useShortcuts(openTasks: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const el = e.target as HTMLElement | null
      if (el && (/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(el.tagName) || el.isContentEditable)) return
      if (e.code === 'Space') {
        e.preventDefault()
        const s = useStore.getState()
        if (s.status === 'running') s.pause()
        else s.start()
      } else if (e.key === 'n' || e.key === 'N') {
        e.preventDefault()
        openTasks()
        setTimeout(() => document.getElementById('quick-add')?.focus(), 0)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [openTasks])
}

export default function App() {
  const hydrated = useHydrated()
  const [tab, setTab] = useState<Tab>('tasks')
  useShortcuts(() => setTab('tasks'))
  useEffect(() => {
    if (!hydrated) return
    const stopSync = startSync(), stopPush = startPushScheduling(), stopBridge = startExtensionBridge()
    return () => { stopSync(); stopPush(); stopBridge() }
  }, [hydrated])
  if (!hydrated) return null

  return (
    <div className="app">
      <Header />
      <div className="layout">
        <aside className="side"><Timer /></aside>
        <main className="content">
          <nav className="tabs" aria-label="Sections">
            {TABS.map((t) => (
              <button key={t.id} className={tab === t.id ? 'on' : ''} aria-current={tab === t.id ? 'page' : undefined} onClick={() => setTab(t.id)}>
                <Icon name={t.icon} size={18} />{t.label}
              </button>
            ))}
          </nav>
          {tab === 'tasks' && <Tasks />}
          {tab === 'stats' && <Reports />}
          {tab === 'settings' && <Settings />}
        </main>
      </div>
      <Celebration />
    </div>
  )
}
