import { useMemo } from 'react'
import { prettyDay } from '../game/format'
import { fmtMinutes, personalRecords } from '../game/records'
import { useGame } from '../game/useGame'
import { useStore } from '../store'

// Your bests. A record is "set" the first time it is reached, so a tie keeps the earlier date.
export function Records() {
  const sessions = useStore((s) => s.sessions), tasks = useStore((s) => s.tasks), projects = useStore((s) => s.projects)
  const goal = useStore((s) => s.goals.find((x) => x.id === 'daily' && !x.deleted))
  const tz = useStore((s) => s.settings.timeZone)
  const g = useGame()
  const r = useMemo(() => personalRecords({ sessions, tasks, projects }, tz, goal, g.today), [sessions, tasks, projects, tz, goal, g.today])

  const cards: { label: string; value: string; sub: string }[] = [
    { label: 'Best day', value: r.bestDay ? fmtMinutes(r.bestDay.minutes) : '–', sub: r.bestDay ? `${prettyDay(r.bestDay.day, g.today)} · ${r.bestDay.sessions} sessions` : 'Finish a session to set it' },
    { label: 'Most sessions in a day', value: r.mostSessions ? String(r.mostSessions.sessions) : '–', sub: r.mostSessions ? prettyDay(r.mostSessions.day, g.today) : '' },
    { label: 'Longest session', value: r.longestSession ? fmtMinutes(r.longestSession.minutes) : '–', sub: r.longestSession ? prettyDay(r.longestSession.day, g.today) : '' },
    { label: 'Best week', value: r.bestWeek ? fmtMinutes(r.bestWeek.minutes) : '–', sub: r.bestWeek ? `week of ${prettyDay(r.bestWeek.from)} · ${r.bestWeek.sessions} sessions` : '' },
    { label: 'Longest streak', value: `${r.longestStreak} day${r.longestStreak === 1 ? '' : 's'}`, sub: 'with the weekly freeze' },
    { label: 'Best combo', value: r.bestCombo ? `${r.bestCombo} in a row` : '–', sub: 'back-to-back sessions' },
    { label: 'All-time focus', value: fmtMinutes(r.totalMinutes), sub: `${r.totalSessions} sessions · ${r.activeDays} active days` },
    { label: 'Tasks completed', value: String(r.tasksDone), sub: 'all time' },
  ]
  return (
    <div className="panel records">
      <div className="forest-head"><h3>Personal records</h3></div>
      <ul className="record-grid">
        {cards.map((c) => (
          <li key={c.label} className="record"><span className="record-label">{c.label}</span><b>{c.value}</b><span className="hint">{c.sub}</span></li>
        ))}
      </ul>
    </div>
  )
}
