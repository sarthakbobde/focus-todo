import { nextGoal } from '../game/achievements'
import { encourage } from '../game/format'
import { useGame } from '../game/useGame'
import { useStore } from '../store'
import { useEffect, useState } from 'react'
import { QuestMini } from './Quests'
import { chestOpenedOn } from './TreasureChest'

// Fills the column under the timer with something useful: today at a glance, and the next thing to aim for.
export function TodayCard() {
  const g = useGame()
  const goal = useStore((s) => s.goals.find((x) => x.id === 'daily' && !x.deleted))
  const trees = g.forest.find((d) => d.day === g.today)?.trees ?? []
  const grown = trees.filter((t) => t.kind !== 'withered')
  const minutes = grown.reduce((a, t) => a + t.minutes, 0)
  const value = goal?.metric === 'minutes' ? minutes : grown.length
  const pct = goal && goal.target > 0 ? Math.min(100, (value / goal.target) * 100) : null
  const chest = g.chest.today
  const [openedOn, setOpenedOn] = useState(chestOpenedOn)
  useEffect(() => { const f = () => setOpenedOn(chestOpenedOn()); window.addEventListener('chest-opened', f); return () => window.removeEventListener('chest-opened', f) }, [])
  const next = nextGoal(g.achievements) // the one you are furthest along, never one that can't be aimed at

  return (
    <div className="panel today-card">
      <h3>Today</h3>
      <div className="today-line"><b>{grown.length}</b> session{grown.length === 1 ? '' : 's'} · <b>{minutes}</b> min focused
        {chest.earned
          ? openedOn !== chest.day && <> · <span className="chest-ready-chip" data-testid="chest-chip" title="Open it on the Hero tab">🎁 Treasure chest ready! Open it on the Hero tab</span></>
          : <> · <span className="hint" data-testid="chest-chip" title={`${chest.left} more session${chest.left === 1 ? '' : 's'} unlock${chest.left === 1 ? 's' : ''} today's treasure chest`}>🎁 {chest.left} more session{chest.left === 1 ? '' : 's'} to today's chest</span></>}
      </div>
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
          <div className="hint">{next.description} · {encourage(next.id, next.value, next.target)}</div>
        </div>
      )}
    </div>
  )
}
