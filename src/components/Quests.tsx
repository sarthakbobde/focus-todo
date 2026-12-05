import { QUESTS } from '../game/balance'
import type { QuestState } from '../game/quests'
import { useGame } from '../game/useGame'

const fmt = (unit: string, v: number) => (unit === 'min' ? `${Math.floor(v / 60)}h ${Math.round(v % 60)}m` : `${Math.floor(v)} ${unit}`)

export function QuestRow({ q, compact = false }: { q: QuestState; compact?: boolean }) {
  const pct = Math.min(100, (q.value / q.def.target) * 100)
  return (
    <li className={`quest ${q.done ? 'done' : ''}`} data-quest={q.def.id} data-tier={q.def.tier}>
      <span className="quest-emoji" aria-hidden="true">{q.done ? '✅' : q.def.emoji}</span>
      <div className="quest-body">
        <div className="quest-title">{q.def.title}</div>
        {!compact && <div className="meter" role="progressbar" aria-label={q.def.title} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}><div style={{ width: `${pct}%` }} /></div>}
      </div>
      <span className="quest-reward hint">{q.done ? 'Done' : `+${q.xp} XP`}</span>
    </li>
  )
}

// Today's three quests, the weekly challenge and the season badge. All derived from your history (see game/quests.ts).
export function Quests() {
  const { quests: r } = useGame()
  const w = r.week, wpct = Math.min(100, (w.value / w.def.target) * 100)
  return (
    <div className="panel quests" data-testid="quests">
      <div className="forest-head"><h3>Daily quests</h3><span className="hint"><b>{r.todayDone}</b> of {r.today.length} done{r.todayDone === r.today.length ? ` · +${QUESTS.perfectDayXp} XP bonus` : ''}</span></div>
      <ul className="quest-list">{r.today.map((q) => <QuestRow key={q.def.id} q={q} />)}</ul>

      <div className={`weekly ${w.done ? 'done' : ''}`} data-testid="weekly">
        <div className="forest-head"><h3>Weekly challenge</h3><span className="hint">{w.done ? 'Won! 🏆' : `+${QUESTS.weeklyReward.xp} XP, ${QUESTS.weeklyReward.gold} gold`}</span></div>
        <div className="quest-title"><span aria-hidden="true">{w.def.emoji}</span> {w.def.title}</div>
        <div className="meter" role="progressbar" aria-label="Weekly challenge" aria-valuenow={Math.round(wpct)} aria-valuemin={0} aria-valuemax={100}><div style={{ width: `${wpct}%` }} /></div>
        <div className="hint">{fmt(w.def.unit, w.value)} of {fmt(w.def.unit, w.def.target)}</div>
      </div>

      <div className="season" data-testid="season">
        <div className="forest-head"><h3>{r.season.label}</h3><span className="hint">{r.season.earned ? 'Badge earned 🏅' : `${r.season.weeksDone} of ${r.season.target} weekly wins for the badge`}</span></div>
        <div className="season-pips" aria-hidden="true">{Array.from({ length: r.season.target }, (_, i) => <span key={i} className={i < r.season.weeksDone ? 'on' : ''} />)}</div>
        {r.badges.length > 0 && <div className="badges" aria-label="Season badges">{r.badges.map((b) => <span key={b.key} className="badge" title={`${b.weeks} weekly wins`}>🏅 {b.label}</span>)}</div>}
      </div>
      <p className="hint">Three new quests every day, the same on every device. Rewards are added to your XP and gold automatically.</p>
    </div>
  )
}

// A compact list for the Today card.
export function QuestMini() {
  const { quests: r } = useGame()
  return (
    <div className="quest-mini" data-testid="quest-mini">
      <div className="next-title">Quests <b>{r.todayDone}/{r.today.length}</b></div>
      <ul className="quest-list">{r.today.map((q) => <QuestRow key={q.def.id} q={q} compact />)}</ul>
    </div>
  )
}
