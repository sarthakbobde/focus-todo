import { useEffect, useState } from 'react'
import { minuteOfDay } from '../reports/compute'
import { loadNudge, nudgeDue } from '../nudge'
import { useStore } from '../store'

export const RETRO_CHOICES = [10, 25, 45]

// A gentle banner when you have not run a timer for a while during your hours: start one now, or log the time you already worked.
export function IdleNudge() {
  const [show, setShow] = useState(false)
  const [openedAt, setOpenedAt] = useState(() => Date.now())
  const [dismissedAt, setDismissedAt] = useState<number | null>(null)
  const start = useStore((s) => s.start), logSession = useStore((s) => s.logSession)
  const [err, setErr] = useState('')

  useEffect(() => {
    const tick = () => {
      const s = useStore.getState(), cfg = loadNudge(), now = Date.now()
      const done = s.sessions.filter((x) => !x.deleted && (x.status ?? 'completed') === 'completed')
      const lastActivity = done.reduce<number | null>((m, x) => Math.max(m ?? 0, x.startedAt + x.durationMs), null)
      const due = nudgeDue({ now, minuteOfDay: minuteOfDay(now, s.settings.timeZone), cfg, status: s.status, lastActivity, openedAt, dismissedAt })
      setShow((was) => {
        if (due && !was && document.hidden && 'Notification' in window && Notification.permission === 'granted') new Notification('Working on something?', { body: 'No timer is running. Start one, or log what you did.', tag: 'idle-nudge' })
        return due
      })
    }
    tick(); const t = setInterval(tick, 20_000)
    const onVis = () => { if (!document.hidden) tick() }
    document.addEventListener('visibilitychange', onVis)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onVis) }
  }, [openedAt, dismissedAt])

  if (!show) return null
  const snooze = () => { setDismissedAt(Date.now()); setShow(false); setErr('') }
  const retro = (min: number) => {
    const now = Date.now(), bad = logSession({ taskId: useStore.getState().activeTaskId, startedAt: now - min * 60_000, minutes: min })
    if (bad) { setErr(bad); return }
    setOpenedAt(now); setShow(false); setErr('')
  }
  return (
    <div className="nudge" role="status" data-testid="idle-nudge">
      <div className="nudge-text"><b>No timer is running.</b> <span className="hint">Working on something?</span></div>
      <div className="nudge-actions">
        <button className="primary" onClick={() => { start(); setShow(false) }}>▶ Start now</button>
        {RETRO_CHOICES.map((m) => <button key={m} onClick={() => retro(m)} title={`Log the last ${m} minutes as a session`} data-retro={m}>I worked {m} min</button>)}
        <button onClick={snooze} aria-label="Not now">Not now</button>
      </div>
      {err && <div className="hint" role="alert">{err}</div>}
    </div>
  )
}
