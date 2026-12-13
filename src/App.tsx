import { Journey } from './components/Journey'
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { Celebration } from './components/Celebration'
import { Forest } from './components/Forest'
import { Icon } from './components/icons'
import { Reports } from './components/reports/Reports'
import { Settings } from './components/Settings'
import { ThemeToggle } from './components/ThemeToggle'
import { BattleCompact } from './components/Battle'
import { TodayCard } from './components/TodayCard'
import { IdleNudge } from './components/IdleNudge'
import { HeroTab } from './components/HeroTab'
import { CommandPalette } from './components/CommandPalette'
import { Tasks } from './components/Tasks'
import { Timer } from './components/Timer'
import { useGame } from './game/useGame'
import { startExtensionBridge } from './extensionBridge'
import { startPushScheduling } from './push'
import { useStore } from './store'
import { startSync } from './sync'
import { equippedKeys } from './game/unlocks'
import { applyAccent, applyBarColour } from './theme'
import { protectStorage } from './storage'
import { BackupReminder } from './components/BackupReminder'
import { dayKey } from './time'
import './App.css'

// Storage is async (IndexedDB), so the store starts empty and fills in a moment later.
// Rendering or syncing before hydration would show/push an empty state.
// Whether the saved data has loaded from IndexedDB (the app shows nothing until then). useSyncExternalStore subscribes
// and re-reads hasHydrated() in one step. The old useState + useEffect version could miss the "finished" event when
// IndexedDB answered between the first render and the effect, and then showed a blank page forever.
function useHydrated() {
  return useSyncExternalStore(useStore.persist.onFinishHydration, useStore.persist.hasHydrated)
}

type Tab = 'tasks' | 'stats' | 'forest' | 'journey' | 'hero' | 'settings'
const TABS: { id: Tab; label: string; icon: 'tasks' | 'chart' | 'tree' | 'map' | 'sword' | 'settings' }[] = [
  { id: 'tasks', label: 'Tasks', icon: 'tasks' }, { id: 'stats', label: 'Stats', icon: 'chart' }, { id: 'forest', label: 'Forest', icon: 'tree' }, { id: 'journey', label: 'Journey', icon: 'map' }, { id: 'hero', label: 'Hero', icon: 'sword' }, { id: 'settings', label: 'Settings', icon: 'settings' },
]

// Level, today's progress and the streak, always visible: the cheapest motivation there is.
function Header({ onOpenForest, onOpenPalette }: { onOpenForest: () => void; onOpenPalette: () => void }) {
  const g = useGame()
  const goal = useStore((s) => s.goals.find((x) => x.id === 'daily' && !x.deleted))
  const tz = useStore((s) => s.settings.timeZone)
  const sessions = useStore((s) => s.sessions)
  const todayKey = dayKey(Date.now(), tz)
  const todayStats = useMemo(() => {
    let n = 0, min = 0
    for (const x of sessions) if (!x.deleted && (x.status ?? 'completed') === 'completed' && dayKey(x.startedAt, tz) === todayKey) { n++; min += x.durationMs / 60_000 }
    return { n, min }
  }, [sessions, tz, todayKey])
  const value = goal?.metric === 'minutes' ? todayStats.min : todayStats.n
  const pct = goal && goal.target > 0 ? Math.min(100, (value / goal.target) * 100) : null
  const streak = g.streak.current

  return (
    <header className="topbar">
      <div className="brand"><span className="logo">🍅</span> <span className="brand-text">Focus Todo</span></div>
      <div className="stats-chips">
        <button className="chip-stat chip-level" onClick={onOpenForest} title={`${g.xp.total.toLocaleString()} XP · ${Math.ceil(g.level.toNext)} to level ${g.level.level + 1}`}>
          <b>Lv {g.level.level}</b><span className="level-name">{g.level.title}</span>
          <span className="mini-meter" role="progressbar" aria-label="Progress to next level" aria-valuenow={Math.round(g.level.progress * 100)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${g.level.progress * 100}%` }} /></span>
        </button>
        <span className="chip-stat chip-gold" title="Gold to spend on hero gear">🪙 <b>{g.gold.spendable.toLocaleString()}</b></span>
        <span className="chip-stat" title="Focus sessions completed today">
          {pct !== null ? <>Today <b>{Math.round(value)}/{goal!.target}</b></> : <><b>{todayStats.n}</b> today</>}
          {pct !== null && <span className="mini-meter" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${pct}%` }} /></span>}
        </span>
        <span className={`chip-stat ${streak > 0 ? 'hot' : ''}`} title="Consecutive days reaching your goal (or any focus if no goal is set). One missed day a week is forgiven.">
          <Icon name="flame" size={15} /> <b>{streak}</b> day{streak === 1 ? '' : 's'}{g.streak.freezeAvailable && streak > 0 && <span aria-label="streak freeze ready" title="Streak freeze ready this week">❄️</span>}
        </span>
        <button className="palette-btn" onClick={onOpenPalette} aria-label="Open the command palette" title="Search tasks and actions (Ctrl+K)"><Icon name="search" size={16} /><span className="palette-text">Search</span> <kbd>Ctrl K</kbd></button>
        <ThemeToggle />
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
  const accent = useStore((s) => equippedKeys(s.settings, s.unlocks).theme)
  useEffect(() => { if (hydrated) applyAccent(accent) }, [hydrated, accent])
  useEffect(() => { if (hydrated) void protectStorage() }, [hydrated]) // ask the browser not to evict our data; harmless if it says no
  const mode = useStore((s) => s.mode)
  useEffect(() => { if (hydrated) applyBarColour(mode) }, [hydrated, accent, mode]) // after applyAccent (declared above) has set the colour
  const [tab, setTab] = useState<Tab>('tasks')
  const [paletteOpen, setPaletteOpen] = useState(false)
  useShortcuts(() => setTab('tasks'))
  useEffect(() => {
    if (!hydrated) return
    const stopSync = startSync(), stopPush = startPushScheduling(), stopBridge = startExtensionBridge()
    return () => { stopSync(); stopPush(); stopBridge() }
  }, [hydrated])
  if (!hydrated) return null

  return (
    <div className="app">
      <Header onOpenForest={() => setTab('forest')} onOpenPalette={() => setPaletteOpen(true)} />
      <BackupReminder />
      <div className="layout">
        <aside className="side"><Timer /><BattleCompact /><TodayCard /></aside>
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
          {tab === 'forest' && <Forest />}
          {tab === 'journey' && <Journey />}
          {tab === 'hero' && <HeroTab />}
          {tab === 'settings' && <Settings />}
        </main>
      </div>
      <CommandPalette open={paletteOpen} setOpen={setPaletteOpen} go={setTab} />
      <IdleNudge />
      <Celebration />
    </div>
  )
}
