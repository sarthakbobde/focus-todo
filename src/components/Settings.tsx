import { setTheme, useTheme, type Theme } from '../theme'
import { useShallow } from 'zustand/react/shallow'
import { useStore } from '../store'
import { Account, PushToggle } from './Account'

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="setting">
      <span className="setting-text"><span className="setting-label">{label}</span>{hint && <span className="hint">{hint}</span>}</span>
      <span className="setting-control">{children}</span>
    </label>
  )
}

export function Settings() {
  const { settings, updateSettings, goals, setDailyGoal } = useStore()
  const loadDemo = useStore((st) => st.loadDemo), clearDemo = useStore((st) => st.clearDemo)
  const demoCount = useStore(useShallow((st) => ({ sessions: st.sessions.filter((x) => x.demo).length, tasks: st.tasks.filter((x) => x.demo).length })))
  const goal = goals.find((g) => g.id === 'daily' && !g.deleted)
  const theme = useTheme() // shared with the header toggle, so the two never disagree
  const num = (k: 'focusMin' | 'shortMin' | 'longMin' | 'longEvery') => (
    <input type="number" min={1} max={k === 'longEvery' ? 12 : 180} value={settings[k]} onChange={(e) => updateSettings({ [k]: Math.max(1, +e.target.value || 1) })} />
  )

  return (
    <section className="settings">
      <div className="panel"><h3>Account &amp; sync</h3><Account /><PushToggle /></div>

      <div className="panel">
        <h3>Timer</h3>
        <Row label="Focus length" hint="minutes">{num('focusMin')}</Row>
        <Row label="Short break" hint="minutes">{num('shortMin')}</Row>
        <Row label="Long break" hint="minutes">{num('longMin')}</Row>
        <Row label="Long break after" hint="focus sessions">{num('longEvery')}</Row>
        <Row label="Auto-start next session"><input type="checkbox" checked={settings.autoStartNext} onChange={(e) => updateSettings({ autoStartNext: e.target.checked })} /></Row>
      </div>

      <div className="panel">
        <h3>Daily goal</h3>
        <Row label="Target" hint="0 turns the goal off">
          <input type="number" min={0} value={goal?.target ?? 0} onChange={(e) => setDailyGoal(goal?.metric ?? 'pomodoros', Math.max(0, +e.target.value || 0))} />
          <select value={goal?.metric ?? 'pomodoros'} onChange={(e) => setDailyGoal(e.target.value as 'minutes' | 'pomodoros', goal?.target ?? 4)} aria-label="Goal unit">
            <option value="pomodoros">pomodoros</option><option value="minutes">minutes</option>
          </select>
        </Row>
      </div>

      <div className="panel">
        <h3>Sound</h3>
        <Row label="Alarm when a session ends"><input type="checkbox" checked={settings.alarm} onChange={(e) => updateSettings({ alarm: e.target.checked })} /></Row>
        <Row label="Ambient noise while focusing">
          <select value={settings.noise} onChange={(e) => updateSettings({ noise: e.target.value as 'off' | 'white' | 'brown' })}>
            <option value="off">Off</option><option value="white">White</option><option value="brown">Brown</option>
          </select>
        </Row>
      </div>

      <div className="panel">
        <h3>Appearance &amp; region</h3>
        <Row label="Theme">
          <select value={theme} onChange={(e) => setTheme(e.target.value as Theme)}>
            <option value="system">Match my device</option><option value="light">Light</option><option value="dark">Dark</option>
          </select>
        </Row>
        <Row label="Time zone" hint="decides what counts as “today”">
          <select value={settings.timeZone} onChange={(e) => updateSettings({ timeZone: e.target.value })}>
            {[...new Set([settings.timeZone, ...Intl.supportedValuesOf('timeZone')])].map((z) => <option key={z}>{z}</option>)}
          </select>
        </Row>
      </div>

      <div className="panel" data-testid="demo-panel">
        <h3>Sample data</h3>
        <p className="hint">{demoCount.sessions > 0 || demoCount.tasks > 0
          ? `Sample data is loaded: ${demoCount.sessions} sessions and ${demoCount.tasks} tasks from the last 60 days. It stays on this device and is never synced.`
          : 'Fill the last 60 days with made-up sessions and tasks so you can try the stats, forest and hero. It stays on this device and is never synced, and you can remove it in one click.'}</p>
        <p className="hint">Heads up: it earns real XP, gold and pet drops. Anything you buy or hatch with them stays after you remove it.</p>
        <div className="log-actions">
          {demoCount.sessions > 0 || demoCount.tasks > 0
            ? <button className="danger" onClick={() => clearDemo()}>Remove sample data</button>
            : <button onClick={() => loadDemo()}>Load sample data</button>}
        </div>
      </div>

      <p className="hint shortcuts">Keyboard: <kbd>Space</kbd> start / pause · <kbd>N</kbd> new task · <kbd>Ctrl</kbd>+<kbd>K</kbd> search and commands</p>
    </section>
  )
}
