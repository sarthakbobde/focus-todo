import { useEffect, useState } from 'react'
import { useStore } from '../store'

const LABEL = { focus: 'Focus', short: 'Short break', long: 'Long break' } as const
const fmt = (ms: number) => {
  const s = Math.ceil(ms / 1000)
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

export function Timer() {
  const { mode, status, endsAt, remainingMs, start, pause, reset, skip, complete } = useStore()
  const [now, setNow] = useState(Date.now())

  // The interval only triggers re-render; truth comes from Date.now() vs endsAt.
  useEffect(() => {
    if (status !== 'running') return
    const id = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(id)
  }, [status])

  const left = status === 'running' && endsAt ? Math.max(0, endsAt - now) : remainingMs

  useEffect(() => {
    if (status === 'running' && endsAt && now >= endsAt) {
      if ('Notification' in window && Notification.permission === 'granted') {
        new Notification(mode === 'focus' ? 'Focus session done!' : 'Break over!')
      }
      complete()
    }
  }, [now, status, endsAt, mode, complete])

  useEffect(() => {
    document.title = status === 'running' ? `${fmt(left)} · ${LABEL[mode]}` : 'Focus Todo'
  }, [left, status, mode])

  const onStart = () => {
    if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission()
    start()
  }

  return (
    <section className={`timer ${mode}`}>
      <div className="mode">{LABEL[mode]}</div>
      <div className="time">{fmt(left)}</div>
      <div className="controls">
        {status === 'running' ? <button onClick={pause}>Pause</button> : <button onClick={onStart}>Start</button>}
        <button onClick={reset}>Reset</button>
        <button onClick={skip}>Skip</button>
      </div>
    </section>
  )
}
