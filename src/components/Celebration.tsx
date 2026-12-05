import { useEffect, useState } from 'react'
import { useStore } from '../store'

// When a focus session finishes ON THIS DEVICE, show a short "well done" toast with confetti.
// Sessions that merely arrive from sync (finished long ago) must not celebrate, so we only react to a completed
// session whose end time is "just now".
const EMOJI = ['🍅', '✨', '🎉', '⭐', '🔥']
const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

export function Celebration() {
  const [toast, setToast] = useState<{ minutes: number; today: number; key: number } | null>(null)

  useEffect(() => {
    let seen = useStore.getState().sessions.length
    return useStore.subscribe((s) => {
      if (s.sessions.length === seen) return
      const added = s.sessions.length > seen
      seen = s.sessions.length
      const last = s.sessions[s.sessions.length - 1]
      if (!added || !last || last.deleted || (last.status ?? 'completed') !== 'completed') return
      if (Math.abs(Date.now() - (last.startedAt + last.durationMs)) > 15_000) return // not finished just now
      const startOfDay = new Date().setHours(0, 0, 0, 0)
      const today = s.sessions.filter((x) => !x.deleted && (x.status ?? 'completed') === 'completed' && x.startedAt >= startOfDay).length
      setToast({ minutes: Math.round(last.durationMs / 60_000), today, key: Date.now() })
    })
  }, [])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 4500)
    return () => clearTimeout(t)
  }, [toast])

  if (!toast) return null
  return (
    <div className="toast" role="status" key={toast.key}>
      {!reducedMotion() && (
        <div className="confetti" aria-hidden="true">
          {Array.from({ length: 22 }, (_, i) => (
            <span key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 7) * 0.07}s`, animationDuration: `${1.4 + (i % 5) * 0.2}s` }}>{EMOJI[i % EMOJI.length]}</span>
          ))}
        </div>
      )}
      <b>Session complete! 🎉</b>
      <span>{toast.minutes} min focused · {toast.today} today</span>
    </div>
  )
}
