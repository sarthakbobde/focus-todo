import { useCallback, useState } from 'react'
import { prettyDay, progressText } from '../game/format'
import { useGame } from '../game/useGame'
import { Forest3D } from './Forest3D'
import { Icon } from './icons'
import { Recap } from './Recap'
import { Records } from './Records'
import { Army } from './Army'
import { BattlePanel } from './Battle'
import { Hero } from './Hero'
import { Pets } from './Pets'
import { Shop } from './Shop'


export function Forest() {
  const g = useGame()
  const { level, xp, streak, achievements, forest, forestStats: fs } = g
  const earned = achievements.filter((a) => a.earned).length
  const sorted = [...achievements].sort((a, b) => +b.earned - +a.earned || b.value / b.target - a.value / a.target)
  const frozenThisWeek = streak.frozenDays.at(-1)

  // 3D is the default; the choice is remembered. If WebGL is missing we quietly fall back to the emoji list.
  const [view, setView] = useState<'3d' | 'list'>(() => { try { return localStorage.getItem('focus-todo-forest-view') === 'list' ? 'list' : '3d' } catch { return '3d' } })
  const [no3d, setNo3d] = useState(false)
  const onUnsupported = useCallback(() => setNo3d(true), [])
  const chooseView = (v: '3d' | 'list') => { setView(v); try { localStorage.setItem('focus-todo-forest-view', v) } catch { /* ignore */ } }
  const empty = fs.grown + fs.withered === 0

  return (
    <section className="forest-page">
      <div className="hero-row">
        <div className="panel level-card">
          <div className="level-top">
            <div className="level-badge" aria-hidden="true">{level.level}</div>
            <div>
              <div className="level-title">Level {level.level} · {level.title}</div>
              <div className="hint">{xp.total.toLocaleString()} XP total</div>
            </div>
          </div>
          <div className="xp-bar" role="progressbar" aria-label="Progress to next level" aria-valuenow={Math.round(level.progress * 100)} aria-valuemin={0} aria-valuemax={100}>
            <i style={{ width: `${Math.max(2, level.progress * 100)}%` }} />
          </div>
          <div className="hint">{Math.ceil(level.toNext).toLocaleString()} XP to level {level.level + 1}</div>
          <ul className="xp-sources" aria-label="Where your XP comes from">
            <li><b>{xp.focus.toLocaleString()}</b> XP from focus</li>
            <li><b>{xp.tasks.toLocaleString()}</b> from tasks</li>
            <li><b>{xp.goals.toLocaleString()}</b> from goal days</li>
          </ul>
          <p className="hint">1 XP per focused minute, +10% for each back-to-back session (up to +50%), +20 per task, +50 per day you hit your goal.{xp.longestChain > 1 && <> Best combo: <b>{xp.longestChain}</b> in a row.</>}</p>
        </div>

        <div className="panel streak-card">
          <div className="streak-num"><Icon name="flame" size={30} /> {streak.current}<span> day{streak.current === 1 ? '' : 's'}</span></div>
          <div className="hint">Longest streak: <b>{streak.longest}</b></div>
          <div className={`freeze ${streak.freezeAvailable ? 'ready' : 'used'}`}>
            <span aria-hidden="true">❄️</span>
            <span>{streak.freezeAvailable ? 'Streak freeze ready this week' : 'Streak freeze used this week'}</span>
          </div>
          <p className="hint">One missed day a week is forgiven automatically{frozenThisWeek && !streak.freezeAvailable ? <> (it saved <b>{prettyDay(frozenThisWeek, g.today)}</b>)</> : null}. It can never cover two days in a row.</p>
          {!streak.todayDone && streak.current > 0 && <p className="nudge">Finish a session today to keep your streak going.</p>}
        </div>
      </div>

      <div className="panel forest-hero">
        <div className="forest-head">
          <h3>Your forest</h3>
          <span className="hint">
            <b>{fs.grown}</b> grown · <b>{fs.withered}</b> withered{fs.health !== null && <> · health <b>{Math.round(fs.health * 100)}%</b></>}
          </span>
          {!empty && !no3d && (
            <div className="seg" role="tablist" aria-label="Forest view">
              <button role="tab" aria-selected={view === '3d'} className={view === '3d' ? 'on' : ''} onClick={() => chooseView('3d')}>3D</button>
              <button role="tab" aria-selected={view === 'list'} className={view === 'list' ? 'on' : ''} onClick={() => chooseView('list')}>List</button>
            </div>
          )}
        </div>
        {empty ? (
          <div className="empty-state"><div className="emoji">🌱</div><p><b>Your forest is empty.</b></p><p>Finish a focus session to plant your first tree. Give up early and it withers.</p></div>
        ) : view === '3d' && !no3d ? (
          <Forest3D onUnsupported={onUnsupported} />
        ) : forest.length === 0 ? (
          <p className="hint">No trees in the last 30 days. Finish a session to plant one.</p>
        ) : (
          <div className="forest" role="list" aria-label="Trees from the last 30 days">
            {forest.map((day) => (
              <div className="forest-day" role="listitem" key={day.day}>
                <span className="forest-label">{prettyDay(day.day, g.today)}</span>
                <span className="trees">
                  {day.trees.map((t) => <span key={t.id} className={`tree ${t.kind}`} title={`${t.label} · ${t.minutes} min`}>{t.emoji}</span>)}
                </span>
              </div>
            ))}
          </div>
        )}
        <p className="hint">Trees grow with session length: under 15 min · 15–29 · 30–59 · an hour or more (the tree set is a reward you can change).{view === 'list' || no3d ? ' Showing the last 30 days.' : ''}{no3d && ' (3D is not available in this browser.)'}</p>
      </div>
      <div className="forest-cols">
      <div className="fcol">
      <BattlePanel />
      <Hero />
      <Army />
      <Pets />
      <Records />
      </div>
      <div className="fcol">
      <Recap />
      <div className="panel">
        <div className="forest-head"><h3>Achievements</h3><span className="hint"><b>{earned}</b> of {achievements.length} unlocked</span></div>
        <ul className="achievements">
          {sorted.map((a) => (
            <li key={a.id} className={`ach ${a.earned ? 'earned' : 'locked'}`} aria-label={`${a.title}: ${a.earned ? 'unlocked' : 'locked'}`}>
              <div className="ach-emoji" aria-hidden="true">{a.emoji}</div>
              <div className="ach-title">{a.title}</div>
              <div className="ach-desc">{a.description}</div>
              {a.earned
                ? <div className="ach-state">Unlocked</div>
                : <><div className="meter"><div style={{ width: `${Math.min(100, (a.value / a.target) * 100)}%` }} /></div><div className="ach-state">{progressText(a.id, a.value, a.target)}</div></>}
            </li>
          ))}
        </ul>
      </div>
      <Shop />
      </div>
      </div>
    </section>
  )
}
