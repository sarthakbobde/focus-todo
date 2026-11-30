import { useEffect, useState } from 'react'
import { elapsedMs, useStore } from '../store'
import { playAlarm, startNoise, stopNoise, unlockAudio } from '../sound'

const LABEL = { focus: 'Focus', short: 'Short break', long: 'Long break', stopwatch: 'Stopwatch' } as const
const fmt = (ms: number, up = false) => {
  const s = up ? Math.floor(ms / 1000) : Math.ceil(ms / 1000)
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60)
  return `${h ? `${h}:${String(m).padStart(2, '0')}` : String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

export function Timer() {
  const store = useStore()
  const { mode, status, endsAt, remainingMs, settings, start, pause, reset, skip, complete, setMode } = store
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

  return (
    <section className={`timer ${mode}`}>
      {status === 'idle' && (mode === 'focus' || stopwatch) && (
        <div className="seg modes">
          <button className={mode === 'focus' ? 'on' : ''} onClick={() => setMode('focus')}>Pomodoro</button>
          <button className={stopwatch ? 'on' : ''} onClick={() => setMode('stopwatch')}>Stopwatch</button>
        </div>
      )}
      <div className="mode">{LABEL[mode]}</div>
      <div className="time">{fmt(left, stopwatch)}</div>
      <div className="controls">
        {status === 'running' ? <button onClick={pause}>Pause</button> : <button onClick={onStart}>{status === 'paused' ? 'Resume' : 'Start'}</button>}
        {stopwatch ? <button onClick={complete} disabled={status === 'idle'}>Finish</button> : <button onClick={skip}>Skip</button>}
        <button onClick={reset}>Reset</button>
      </div>
    </section>
  )
}
