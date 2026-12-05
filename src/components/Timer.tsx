import { useEffect, useState } from 'react'
import { playAlarm, startNoise, stopNoise, unlockAudio } from '../sound'
import { elapsedMs, modeMs, useStore } from '../store'
import { growthEmoji } from '../game/forest'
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

  // The interval only triggers re-render; truth comes from Date.now() vs the stored timestamps.
  useEffect(() => {
    if (status !== 'running') return
    const id = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(id)
  }, [status])

  const left = stopwatch ? elapsedMs(store, now) : status === 'running' && endsAt ? Math.max(0, endsAt - now) : remainingMs

  // Countdown finished (also fires when a running timer arrives from another device and has since run out).
  useEffect(() => {
    if (!stopwatch && status === 'running' && endsAt && now >= endsAt) {
      if (settings.alarm) playAlarm()
      if ('Notification' in window && Notification.permission === 'granted') {
        new Notification(mode === 'focus' ? 'Focus session done!' : 'Break over!', { tag: 'timer' }) // same tag as the push notification: one alert, not two
      }
      complete()
    }
  }, [now, status, endsAt, mode, stopwatch, settings.alarm, complete])

  // Ambient noise only while actually focusing.
  const focusing = status === 'running' && (mode === 'focus' || stopwatch)
  useEffect(() => {
    if (focusing && settings.noise !== 'off') startNoise(settings.noise)
    return stopNoise
  }, [focusing, settings.noise])

  useEffect(() => {
    document.title = status === 'running' ? `${fmt(left, stopwatch)} · ${LABEL[mode]}` : 'Focus Todo'
  }, [left, status, mode, stopwatch])

  const onStart = () => {
    unlockAudio() // must happen inside a user gesture
    if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission()
    start()
  }

  // Ring: fraction elapsed for a countdown; for the stopwatch, one sweep per hour.
  const total = modeMs(mode, settings)
  const progress = stopwatch ? (left % 3_600_000) / 3_600_000 : total ? 1 - left / total : 0
  const cycle = settings.longEvery
  const filled = mode === 'long' ? cycle : focusCount % cycle
  const open = tasks.filter((t) => !t.deleted && !t.completed)
  const running = status === 'running'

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
          <div className="sapling" aria-hidden="true" title="Your tree grows while you focus. Give up and it withers.">{growthEmoji(stopwatch ? Math.min(1, left / (25 * 60_000)) : progress)}</div>
        )}
      </div>

      {!stopwatch && (
        <div className="cycle" aria-label={`${filled} of ${cycle} focus sessions done before the long break`}>
          {Array.from({ length: cycle }, (_, i) => <span key={i} className={`pip ${i < filled ? 'done' : ''} ${mode === 'focus' && running && i === filled ? 'now' : ''}`} />)}
        </div>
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
