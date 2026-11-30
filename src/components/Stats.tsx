import { useMemo } from 'react'
import { useStore } from '../store'

const DAY = 86_400_000

export function Stats() {
  const allSessions = useStore((s) => s.sessions)
  const sessions = useMemo(() => allSessions.filter((x) => !x.deleted), [allSessions])
  const tasks = useStore((s) => s.tasks)
  const projects = useStore((s) => s.projects)

  // Derived on the fly from the session log: single source of truth, easy to sync/aggregate server-side later.
  const { days, byProject, todayMin, total } = useMemo(() => {
    const startOfToday = new Date().setHours(0, 0, 0, 0)
    const days = Array.from({ length: 7 }, (_, i) => {
      const from = startOfToday - (6 - i) * DAY
      const min = sessions.filter((x) => x.startedAt >= from && x.startedAt < from + DAY).reduce((a, x) => a + x.durationMs, 0) / 60_000
      return { label: new Date(from).toLocaleDateString(undefined, { weekday: 'short' }), min }
    })
    const taskProject = new Map(tasks.map((t) => [t.id, t.projectId]))
    const byProject = new Map<string, number>()
    for (const x of sessions) {
      const pid = (x.taskId && taskProject.get(x.taskId)) || 'inbox'
      byProject.set(pid, (byProject.get(pid) ?? 0) + x.durationMs / 60_000)
    }
    return { days, byProject, todayMin: days[6].min, total: sessions.length }
  }, [sessions, tasks])

  const max = Math.max(1, ...days.map((d) => d.min))
  return (
    <section className="stats">
      <p>Today: <b>{Math.round(todayMin)} min</b> · Total sessions: <b>{total}</b></p>
      <div className="bars">
        {days.map((d) => (
          <div key={d.label} className="bar">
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
