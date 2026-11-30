import { useMemo } from 'react'
import { useStore } from '../store'
import { dayKey, lastDays, weekdayLabel } from '../time'

export function Stats() {
  const allSessions = useStore((s) => s.sessions)
  const tasks = useStore((s) => s.tasks)
  const projects = useStore((s) => s.projects)
  const goal = useStore((s) => s.goals.find((g) => g.id === 'daily' && !g.deleted))
  const tz = useStore((s) => s.settings.timeZone)

  const { days, byProject, today, total, abandoned } = useMemo(() => {
    // Only completed focus sessions count toward KPIs. (Records from before Phase 1 have no status: completed.)
    const live = allSessions.filter((x) => !x.deleted)
    const done = live.filter((x) => (x.status ?? 'completed') === 'completed')
    const perDay = new Map<string, { min: number; n: number }>()
    for (const x of done) {
      const k = dayKey(x.startedAt, tz)
      const cur = perDay.get(k) ?? { min: 0, n: 0 }
      perDay.set(k, { min: cur.min + x.durationMs / 60_000, n: cur.n + 1 })
    }
    const keys = lastDays(7, Date.now(), tz)
    const days = keys.map((k) => ({ key: k, label: weekdayLabel(k), ...(perDay.get(k) ?? { min: 0, n: 0 }) }))
    const taskProject = new Map(tasks.map((t) => [t.id, t.projectId]))
    const byProject = new Map<string, number>()
    for (const x of done) {
      const pid = (x.taskId && taskProject.get(x.taskId)) || 'inbox'
      byProject.set(pid, (byProject.get(pid) ?? 0) + x.durationMs / 60_000)
    }
    return { days, byProject, today: days[6], total: done.length, abandoned: live.length - done.length }
  }, [allSessions, tasks, tz])

  const progress = goal ? (goal.metric === 'minutes' ? today.min : today.n) / goal.target : null
  const max = Math.max(1, ...days.map((d) => d.min))
  return (
    <section className="stats">
      <p>Today: <b>{Math.round(today.min)} min</b> ({today.n} 🍅) · Total sessions: <b>{total}</b> · Interrupted: <b>{abandoned}</b></p>
      {goal && progress !== null && (
        <p>Daily goal: <b>{Math.min(100, Math.round(progress * 100))}%</b> ({goal.target} {goal.metric})</p>
      )}
      <div className="bars">
        {days.map((d) => (
          <div key={d.key} className="bar">
            <div style={{ height: `${(d.min / max) * 100}%` }} title={`${Math.round(d.min)} min`} />
            <span>{d.label}</span>
          </div>
        ))}
      </div>
      <ul>
        {[...byProject].map(([pid, min]) => (
          <li key={pid}>{projects.find((p) => p.id === pid)?.name ?? 'Inbox'}: {Math.round(min)} min</li>
        ))}
      </ul>
    </section>
  )
}
