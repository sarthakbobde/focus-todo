import { overtimeCandidate } from '../overtime'
import { useEffect, useMemo, useState } from 'react'
import { playAlarm, startNoise, stopNoise } from '../sound'
import { elapsedMs, modeMs, useStore } from '../store'
import { growthEmoji } from '../game/forest'
import { equippedKeys } from '../game/unlocks'
import { comboAt, comboBase } from '../game/xp'
import { Icon } from './icons'

const LABEL = { focus: 'Focus', short: 'Short break', long: 'Long break', stopwatch: 'Stopwatch' } as const
const fmt = (ms: number, up = false) => {
  const s = up ? Math.floor(ms / 1000) : Math.ceil(ms / 1000)
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60)
  return `${h ? `${h}:${String(m).padStart(2, '0')}` : String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

const R = 96, C = 2 * Math.PI * R // ring geometry

export function Timer() {
  const store = useStore()
  const { mode, status, endsAt, remainingMs, settings, tasks, activeTaskId, focusCount, start, pause, reset, skip, complete, setMode, setActiveTask } = store
  const [now, setNow] = useState(Date.now())
  const stopwatch = mode === 'stopwatch'
  const equipped = equippedKeys(settings, store.unlocks) // what the user bought AND equipped (falls back to the free default)

  // The interval only triggers re-render; truth comes from Date.now() vs the stored timestamps.
  useEffect(() => {
    if (status !== 'running') return
    const id = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(id)
  }, [status])
  // A slow tick while idle keeps the "combo ends in N min" text honest.
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(id) }, [])

  // Combo: scan the history only when the sessions change; the clock part is cheap arithmetic.
  const comboBaseMemo = useMemo(() => comboBase(store.sessions), [store.sessions])
  const focusRun = status === 'running' && (mode === 'focus' || stopwatch)
  // A running focus session counts as back-to-back if it STARTED inside the window, however long it then takes.
  const combo = comboAt(comboBaseMemo, focusRun && store.startedAt ? store.startedAt : now)

  const left = stopwatch ? elapsedMs(store, now) : status === 'running' && endsAt ? Math.max(0, endsAt - now) : remainingMs

  // Countdown finished (also fires when a running timer arrives from another device and has since run out).
  useEffect(() => {
    if (!stopwatch && status === 'running' && endsAt && now >= endsAt) {
      if (settings.alarm) playAlarm(equipped.sound)
      if ('Notification' in window && Notification.permission === 'granted') {
        // Same tag as the push notification: one alert, not two. It stays until you dismiss it, so you cannot miss it.
        new Notification(mode === 'focus' ? 'Focus session done! 🍅' : 'Break over!', { tag: 'timer', requireInteraction: true, body: mode === 'focus' ? 'Open the app to take a break, or keep going.' : 'Ready for the next one?' })
      }
      if (document.hidden) setFlash(true)
      complete()
    }
  }, [now, status, endsAt, mode, stopwatch, settings.alarm, equipped.sound, complete])

  // Ambient noise only while actually focusing.
  const focusing = status === 'running' && (mode === 'focus' || stopwatch)
  useEffect(() => {
    if (focusing && settings.noise !== 'off') startNoise(settings.noise)
    return stopNoise
  }, [focusing, settings.noise])

  // When a session ends while this tab is hidden, flash the tab title until you come back.
  const [flash, setFlash] = useState(false)
  useEffect(() => {
    if (!flash) return
    const id = setInterval(() => { document.title = document.title.startsWith('⏰') ? 'Focus Todo' : '⏰ Time is up!' }, 900)
    const stop = () => { if (!document.hidden) setFlash(false) }
    document.addEventListener('visibilitychange', stop)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', stop) }
  }, [flash])
  useEffect(() => {
    if (flash) return
    document.title = status === 'running' ? `${fmt(left, stopwatch)} · ${LABEL[mode]}` : 'Focus Todo'
  }, [left, status, mode, stopwatch, flash])

  const onStart = () => start() // the store prepares audio and notification permission (see sound.ts prepareAlerts)

  // Ring: fraction elapsed for a countdown; for the stopwatch, one sweep per hour.
  const total = modeMs(mode, settings)
  const progress = stopwatch ? (left % 3_600_000) / 3_600_000 : total ? 1 - left / total : 0
  const cycle = settings.longEvery
  const filled = mode === 'long' ? cycle : focusCount % cycle
  const open = tasks.filter((t) => !t.deleted && !t.completed)
  const running = status === 'running'
  const keepGoing = useStore((s) => s.keepGoing)
  const overtime = overtimeCandidate(store.sessions, mode, status, now)

  return (
    <section className={`timer ${mode} ${running ? 'is-running' : ''}`} aria-label="Timer">
      {status === 'idle' && (mode === 'focus' || stopwatch) ? (
        <div className="modes" role="tablist" aria-label="Timer type">
          <button role="tab" aria-selected={!stopwatch} className={!stopwatch ? 'on' : ''} onClick={() => setMode('focus')}>Pomodoro</button>
          <button role="tab" aria-selected={stopwatch} className={stopwatch ? 'on' : ''} onClick={() => setMode('stopwatch')}>Stopwatch</button>
        </div>
      ) : <div className="modes-spacer" />}

      <div className="mode">{LABEL[mode]}</div>

      <div className="ring-wrap">
        <svg className="ring" viewBox="0 0 220 220" role="img" aria-label={`${Math.round(progress * 100)}% elapsed`}>
          <circle className="ring-track" cx="110" cy="110" r={R} />
          <circle className="ring-progress" cx="110" cy="110" r={R} strokeDasharray={C} strokeDashoffset={C * (1 - progress)} transform="rotate(-90 110 110)" />
        </svg>
        <div className="time" aria-live="off">{fmt(left, stopwatch)}</div>
        {(mode === 'focus' || stopwatch) && status !== 'idle' && (
          <div className="sapling" aria-hidden="true" title="Your tree grows while you focus. Give up and it withers.">{growthEmoji(stopwatch ? Math.min(1, left / (25 * 60_000)) : progress, equipped.trees)}</div>
        )}
      </div>

      {!stopwatch && (
        <div className="cycle" aria-label={`${filled} of ${cycle} focus sessions done before the long break`}>
          {Array.from({ length: cycle }, (_, i) => <span key={i} className={`pip ${i < filled ? 'done' : ''} ${mode === 'focus' && running && i === filled ? 'now' : ''}`} />)}
        </div>
      )}

      {combo.chain > 0 && (
        <div className="combo" title="Finish focus sessions back to back (start the next within 30 minutes) to raise your XP rate, up to +50%. Giving up a session resets it.">
          🔥 <b>Combo ×{combo.next.toFixed(1)}</b>
          <span>{focusRun ? 'active' : mode === 'focus' || stopwatch ? `start within ${Math.max(1, Math.ceil(combo.msLeft / 60_000))} min to keep it` : `ends in ${Math.max(1, Math.ceil(combo.msLeft / 60_000))} min`}</span>
        </div>
      )}

      {overtime && (
        <button className="keep-going" onClick={keepGoing} data-testid="keep-going" title="Still working? Continue the session you just finished; the time since the alarm counts too.">
          ⏱ Keep going <small>(still working? the time since the alarm counts)</small>
        </button>
      )}

      <div className="controls">
        {running
          ? <button className="primary" onClick={pause}><Icon name="pause" /> Pause</button>
          : <button className="primary" onClick={onStart}><Icon name="play" /> {status === 'paused' ? 'Resume' : 'Start'}</button>}
        {stopwatch ? <button onClick={complete} disabled={status === 'idle'}>Finish</button> : <button onClick={skip}>Skip</button>}
        <button onClick={reset}>Reset</button>
      </div>

      <label className="focus-on">
        <Icon name="crosshair" size={16} />
        <span>Focusing on</span>
        <select value={activeTaskId ?? ''} onChange={(e) => setActiveTask(e.target.value || null)} aria-label="Task to focus on">
          <option value="">No specific task</option>
          {open.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
        </select>
      </label>
    </section>
  )
}
