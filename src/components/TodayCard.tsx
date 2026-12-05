import { progressText } from '../game/format'
import { useGame } from '../game/useGame'
import { useStore } from '../store'
import { QuestMini } from './Quests'

// Fills the column under the timer with something useful: today at a glance, and the next thing to aim for.
export function TodayCard() {
  const g = useGame()
  const goal = useStore((s) => s.goals.find((x) => x.id === 'daily' && !x.deleted))
  const trees = g.forest.find((d) => d.day === g.today)?.trees ?? []
  const grown = trees.filter((t) => t.kind !== 'withered')
  const minutes = grown.reduce((a, t) => a + t.minutes, 0)
  const value = goal?.metric === 'minutes' ? minutes : grown.length
  const pct = goal && goal.target > 0 ? Math.min(100, (value / goal.target) * 100) : null
  // The nearest goal: least effort left, with minute-based ones counted in hours so they compare fairly with counts.
  const left = (a: { id: string; value: number; target: number }) => (a.target - a.value) / (a.id.startsWith('hours') ? 60 : 1)
  const next = g.achievements.filter((a) => !a.earned).sort((a, b) => left(a) - left(b) || a.target - b.target)[0]

  return (
    <div className="panel today-card">
      <h3>Today</h3>
      <div className="today-line"><b>{grown.length}</b> session{grown.length === 1 ? '' : 's'} · <b>{minutes}</b> min focused</div>
      {pct !== null && goal && (
        <>
          <div className="meter" role="progressbar" aria-label="Daily goal" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}><div style={{ width: `${pct}%` }} /></div>
          <div className="hint">{pct >= 100 ? 'Daily goal reached 🎉' : `${Math.round(value)} of ${goal.target} ${goal.metric} for today's goal`}</div>
        </>
      )}
      <div className="trees today-trees" aria-label="Trees planted today">
        {trees.length === 0
          ? <span className="hint">🌱 Your first tree of the day is waiting.</span>
          : trees.map((t) => <span key={t.id} className={`tree ${t.kind}`} title={`${t.label} · ${t.minutes} min`}>{t.emoji}</span>)}
      </div>
      <QuestMini />
      {next && (
        <div className="next-ach">
          <div className="next-title"><span aria-hidden="true">{next.emoji}</span> Next: <b>{next.title}</b></div>
          <div className="meter"><div style={{ width: `${Math.min(100, (next.value / next.target) * 100)}%` }} /></div>
          <div className="hint">{next.description} · {progressText(next.id, next.value, next.target)}</div>
        </div>
      )}
    </div>
  )
}
