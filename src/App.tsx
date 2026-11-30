import { useEffect, useState } from 'react'
import { Account, PushToggle } from './components/Account'
import { startExtensionBridge } from './extensionBridge'
import { startPushScheduling } from './push'
import { startSync } from './sync'
import { Reports } from './components/reports/Reports'
import { Tasks } from './components/Tasks'
import { Timer } from './components/Timer'
import { useStore } from './store'
import './App.css'

// Storage is async (IndexedDB), so the store starts empty and fills in a moment later.
// Rendering or syncing before hydration would show/push an empty state.
function useHydrated() {
  const [ok, setOk] = useState(useStore.persist.hasHydrated())
  useEffect(() => useStore.persist.onFinishHydration(() => setOk(true)), [])
  return ok
}

export default function App() {
  const hydrated = useHydrated()
  const [tab, setTab] = useState<'tasks' | 'stats' | 'settings'>('tasks')
  const { settings, updateSettings, goals, setDailyGoal } = useStore()
  const goal = goals.find((g) => g.id === 'daily' && !g.deleted)
  useEffect(() => {
    if (!hydrated) return
    const stopSync = startSync(), stopPush = startPushScheduling(), stopBridge = startExtensionBridge()
    return () => { stopSync(); stopPush(); stopBridge() }
  }, [hydrated])
  if (!hydrated) return null
  return (
    <main>
      <Timer />
      <nav>
        {(['tasks', 'stats', 'settings'] as const).map((t) => (
          <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t}</button>
        ))}
      </nav>
      {tab === 'tasks' && <Tasks />}
      {tab === 'stats' && <Reports />}
      {tab === 'settings' && (
        <section className="settings">
          <Account />
          <PushToggle />
          {(['focusMin', 'shortMin', 'longMin', 'longEvery'] as const).map((k) => (
            <label key={k}>{k}
              <input type="number" min={1} value={settings[k]} onChange={(e) => updateSettings({ [k]: Math.max(1, +e.target.value || 1) })} />
            </label>
          ))}
          <label>dailyGoal
            <span>
              <input type="number" min={0} style={{ width: 70 }} value={goal?.target ?? 0}
                onChange={(e) => setDailyGoal(goal?.metric ?? 'pomodoros', Math.max(0, +e.target.value || 0))} />
              <select value={goal?.metric ?? 'pomodoros'} onChange={(e) => setDailyGoal(e.target.value as 'minutes' | 'pomodoros', goal?.target ?? 4)}>
                <option value="pomodoros">pomodoros</option><option value="minutes">minutes</option>
              </select>
            </span>
          </label>
          <label>timeZone
            <select value={settings.timeZone} onChange={(e) => updateSettings({ timeZone: e.target.value })}>
              {[...new Set([settings.timeZone, ...Intl.supportedValuesOf('timeZone')])].map((z) => <option key={z}>{z}</option>)}
            </select>
          </label>
          <label>Ambient noise
            <select value={settings.noise} onChange={(e) => updateSettings({ noise: e.target.value as 'off' | 'white' | 'brown' })}>
              <option value="off">Off</option><option value="white">White</option><option value="brown">Brown</option>
            </select>
          </label>
          <label><input type="checkbox" checked={settings.alarm} onChange={(e) => updateSettings({ alarm: e.target.checked })} /> Alarm sound</label>
          <label><input type="checkbox" checked={settings.autoStartNext} onChange={(e) => updateSettings({ autoStartNext: e.target.checked })} /> Auto-start next</label>
        </section>
      )}
    </main>
  )
}
