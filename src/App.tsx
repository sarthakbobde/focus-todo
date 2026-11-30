import { useEffect, useState } from 'react'
import { Account } from './components/Account'
import { startSync } from './sync'
import { Stats } from './components/Stats'
import { Tasks } from './components/Tasks'
import { Timer } from './components/Timer'
import { useStore } from './store'
import './App.css'

export default function App() {
  const [tab, setTab] = useState<'tasks' | 'stats' | 'settings'>('tasks')
  const { settings, updateSettings } = useStore()
  useEffect(() => startSync(), [])
  return (
    <main>
      <Timer />
      <nav>
        {(['tasks', 'stats', 'settings'] as const).map((t) => (
          <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t}</button>
        ))}
      </nav>
      {tab === 'tasks' && <Tasks />}
      {tab === 'stats' && <Stats />}
      {tab === 'settings' && (
        <section className="settings">
          <Account />
          {(['focusMin', 'shortMin', 'longMin', 'longEvery'] as const).map((k) => (
            <label key={k}>{k}
              <input type="number" min={1} value={settings[k]} onChange={(e) => updateSettings({ [k]: Math.max(1, +e.target.value || 1) })} />
            </label>
          ))}
          <label><input type="checkbox" checked={settings.autoStartNext} onChange={(e) => updateSettings({ autoStartNext: e.target.checked })} /> Auto-start next</label>
        </section>
      )}
    </main>
  )
}
