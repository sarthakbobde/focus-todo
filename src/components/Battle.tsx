import { useEffect, useMemo, useState } from 'react'
import { BATTLE } from '../game/balance'
import { enemyHp, type Battle, type WeekSlot } from '../game/battle'
import { enemyForDay, enemyPixels } from '../game/enemies'
import { nextBossDay } from '../game/pets'
import { emitHit, onHit, type Hit } from '../game/hitFx'
import { useGame } from '../game/useGame'
import { seasonOf } from '../time'
import { Warband } from './Army'
import { Arena } from './Arena'

// An enemy drawn as pixel art (game/enemies.ts), like the hero: no image files. `live` enemies react when you finish a
// session or task (shake, flash, a slash and the damage number), and lie down once they are beaten.
export function EnemyArt({ id, size = 96, label, live = false, defeated = false, day }: { id: string; size?: number; label?: string; live?: boolean | 'replay'; defeated?: boolean; day?: string }) {
  const season = day ? seasonOf(day).id : undefined
  const px = useMemo(() => enemyPixels(id, season), [id, season])
  const [hit, setHit] = useState<Hit | null>(null)
  useEffect(() => {
    if (!live) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const off = onHit((h) => { setHit(h); clearTimeout(timer); timer = setTimeout(() => setHit(null), 1300) }, live === 'replay' ? 'replay' : 'live')
    return () => { off(); clearTimeout(timer) }
  }, [live])
  return (
    <span className={`enemy-wrap ${defeated ? 'ko' : ''}`} data-testid={live ? 'enemy-live' : undefined}>
      <svg key={hit?.id ?? 0} viewBox={`0 0 ${px.w} ${px.h}`} width={size} height={size} role="img" shapeRendering="crispEdges" className={`enemy-art ${hit ? 'hit' : ''}`} aria-label={label ?? id}>
        {px.rects.map((r, i) => <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill={r.fill} />)}
      </svg>
      {hit && <><span key={`s${hit.id}`} className="slash" aria-hidden="true" /><span key={`d${hit.id}`} className="dmg-float" data-testid="damage-float" role="status">-{hit.damage}</span></>}
    </span>
  )
}

const ICON = { won: '✅', lost: '❌', frozen: '❄️', live: '⚔️' } as const
const WORD = { won: 'Victory', lost: 'Defeat', frozen: 'Rest day', live: 'Fighting' } as const
const dayLabel = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })

function HpBar({ b }: { b: Battle }) {
  const left = Math.max(0, b.hp - b.damage), pct = Math.max(0, Math.min(100, (left / b.hp) * 100))
  return (
    <div className="hp" data-testid="enemy-hp">
      <div className="meter hp-meter" role="progressbar" aria-label={`${b.enemy.name} HP`} aria-valuenow={left} aria-valuemin={0} aria-valuemax={b.hp}><div style={{ width: `${pct}%` }} /></div>
      <div className="hint"><b>{left}</b> / {b.hp} HP{b.defeated ? ' · defeated!' : ''}{b.reinforce > 0 && <span title="Enemies you did not finish earlier are still on the field and help this one"> · includes +{b.reinforce} from the backlog</span>}</div>
    </div>
  )
}

// The fight under the timer, so you see the enemy's HP drop as you work.
export function BattleCompact() {
  const { battle } = useGame()
  const b = battle.today
  const need = Math.max(0, b.hp - b.damage)
  return (
    <div className={`panel battle-compact ${b.defeated ? 'won' : ''}`} data-testid="battle-compact">
      <Arena b={b} channel="live" dealt={b.damage} />
      <div className="battle-compact-body">
        <div className="battle-name">{b.boss && <span className="boss-tag">BOSS</span>}{b.enemy.name}</div>
        <HpBar b={b} />
        {b.showdown && b.helpers.length > 0 && <div className="hint" data-testid="showdown-hint">⚔️ <b>Sunday showdown:</b> {b.helpers.length} {b.helpers.length === 1 ? 'enemy you lost to is' : 'enemies you lost to are'} back beside the boss ({b.helpers.map((h) => h.enemy.name).join(', ')}). Beat the boss and they all fall.</div>}
        {!b.showdown && b.helpers.length > 0 && <div className="hint" data-testid="backlog-hint">🩹 {b.helpers.length} wounded {b.helpers.length === 1 ? 'enemy is' : 'enemies are'} still on the field{b.power.army.bonus > 0 ? ' · your army is wearing them down' : ' · a bigger army would clear them'}</div>}
        <div className="hint">{b.defeated ? 'Won! Loot arrives at midnight.' : `About ${Math.ceil(need / b.power.multiplier)} more focus minutes to win.`}</div>
      </div>
    </div>
  )
}

const timeLabel = (ts: number) => new Date(ts).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })

// Plays a day's fight back, blow by blow, with the HP bar dropping. It only reads the day's recorded blows (nothing is stored).
function Replay({ b, onClose }: { b: Battle; onClose: () => void }) {
  const [step, setStep] = useState(0) // how many blows have landed
  const [run, setRun] = useState(0) // bump to (re)start
  const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
  useEffect(() => {
    setStep(0)
    if (reduced) { setStep(b.hits.length); return }
    let i = 0, timer: ReturnType<typeof setTimeout>
    const next = () => {
      if (i >= b.hits.length) return
      const h = b.hits[i++], total = b.hits.slice(0, i).reduce((s, x) => s + x.damage, 0)
      setStep(i); emitHit(h.damage, total >= b.hp, 'replay')
      timer = setTimeout(next, 1100)
    }
    timer = setTimeout(next, 500)
    return () => clearTimeout(timer)
  }, [b, run, reduced])
  const dealt = b.hits.slice(0, step).reduce((s, x) => s + x.damage, 0)
  const left = Math.max(0, b.hp - dealt), pct = Math.max(0, Math.min(100, (left / b.hp) * 100)), won = dealt >= b.hp
  return (
    <div className="replay-backdrop" role="dialog" aria-modal="true" aria-label={`Replay of ${dayLabel(b.day)}`} data-testid="replay" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="replay panel">
        <div className="forest-head"><h3>Replay · {dayLabel(b.day)}</h3><button onClick={onClose} aria-label="Close replay">✕</button></div>
        <div className="replay-stage">
          <Arena b={b} channel="replay" dealt={dealt} />
          <div className="replay-info">
            <div className="battle-name">{b.boss && <span className="boss-tag">BOSS</span>}{b.enemy.name}</div>
            <div className="meter hp-meter" role="progressbar" aria-label="Replay HP" aria-valuenow={left} aria-valuemin={0} aria-valuemax={b.hp}><div style={{ width: `${pct}%` }} /></div>
            <div className="hint" data-testid="replay-hp"><b>{left}</b> / {b.hp} HP{won ? ' · defeated!' : ''}</div>
          </div>
        </div>
        {b.hits.length === 0 ? <p className="hint">No blows were struck that day.</p> : (
          <ol className="replay-hits" aria-label="Blows">
            {b.hits.map((h, i) => <li key={i} className={i < step ? 'landed' : ''}><span>{timeLabel(h.at)}</span><span>{h.kind === 'task' ? '✅ task' : '🍅 session'}</span><b>-{h.damage}</b></li>)}
          </ol>
        )}
        <div className="replay-actions"><button onClick={() => setRun((n) => n + 1)}>↻ Replay</button><span className="hint">{b.outcome === 'live' ? 'So far today' : WORD[b.outcome]}: {b.damage} of {b.hp} HP</span></div>
      </div>
    </div>
  )
}

const SEEN_KEY = 'focus-todo-battle-seen' // per-device convenience only: which result you already dismissed
const readSeen = () => { try { return localStorage.getItem(SEEN_KEY) } catch { return null } }

// Sunday's boss, shown ahead of time with its HP against your power today (it grows as you train, so it is an estimate).
function BossPreview({ b, today }: { b: Battle; today: string }) {
  const day = b.boss ? today : nextBossDay(today), boss = enemyForDay(day)
  const total = { strength: b.power.base.strength + b.power.gear.strength, focus: b.power.base.focus + b.power.gear.focus, resolve: b.power.base.resolve + b.power.gear.resolve }
  const hp = enemyHp(boss, b.power.base, total), minutes = Math.ceil(hp / b.power.multiplier)
  const when = b.boss ? 'Today' : new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' })
  return (
    <div className="boss-preview" data-testid="boss-preview">
      <EnemyArt id={boss.id} size={56} label={boss.name} />
      <div>
        <div><b>👑 {b.boss ? 'Boss today' : 'Next boss'}: {boss.name}</b> <span className="hint">· {when}</span></div>
        <div className="hint">{boss.blurb}</div>
        <div className="hint">About {hp} HP at your power today (roughly {minutes} focus minutes) · 🪙 {boss.gold} loot · 🐉 dragon eggs drop · losing to it never breaks your streak</div>
      </div>
    </div>
  )
}

const slotNote = (w: WeekSlot) => w.state === 'won' ? 'Defeated' : w.state === 'lost' ? (w.survivor ? `On the field · ${Math.round((w.survivor.hpLeft / w.survivor.hpMax) * 100)}% HP` : 'Cleared ✓') : w.state === 'frozen' ? 'Rest day' : w.state === 'live' ? 'Fighting now' : w.enemy.boss ? 'Boss · last' : 'Waiting'
// The week's whole line-up: defeated enemies fade out behind the boss, survivors stay wounded on the field.
function WeekStrip({ week }: { week: WeekSlot[] }) {
  return (
    <ol className="week-strip" data-testid="week-strip" aria-label="This week's enemies">
      {week.map((w) => (
        <li key={w.day} className={`wk ${w.state} ${w.survivor ? 'survivor' : ''} ${w.enemy.boss ? 'boss' : ''}`} data-day={w.day} data-state={w.survivor ? 'survivor' : w.state} title={`${w.enemy.name} · ${slotNote(w)}`}>
          <span className="wk-art"><EnemyArt id={w.enemy.id} size={44} label={w.enemy.name} day={w.day} /></span>
          <b>{dayLabel(w.day).split(',')[0]}</b>
          {w.survivor && <span className="wk-hp" aria-hidden="true"><i style={{ width: `${Math.round((w.survivor.hpLeft / w.survivor.hpMax) * 100)}%` }} /></span>}
          <small>{slotNote(w)}</small>
        </li>
      ))}
    </ol>
  )
}

export function BattlePanel() {
  const { battle, gold } = useGame()
  const b = battle.today, y = battle.yesterday
  const [seen, setSeen] = useState(readSeen)
  const [replay, setReplay] = useState<Battle | null>(null)
  const dismiss = () => { try { localStorage.setItem(SEEN_KEY, y!.day) } catch { /* private mode: it just comes back */ } setSeen(y!.day) }
  const log = battle.history.slice(0, BATTLE.maxHistoryShown)
  const need = Math.max(0, b.hp - b.damage)

  return (
    <div className="panel battle" data-testid="battle">
      <div className="forest-head">
        <h3>{battle.campaign ? 'Weekly campaign' : 'Daily battle'}</h3>
        <span className="hint" title="Wins in a row. A boss you lose to does not break it, and a rest day (streak freeze) just waits.">🔥 <b>{battle.winStreak}</b> win{battle.winStreak === 1 ? '' : 's'} in a row</span>
      </div>

      {y && seen !== y.day && (
        <div className={`battle-result ${y.outcome}`} role="status" data-testid="battle-result">
          <span aria-hidden="true">{ICON[y.outcome]}</span>
          <div>
            <b>Yesterday: {WORD[y.outcome]}{y.outcome === 'won' || y.outcome === 'lost' ? ` against ${y.enemy.name}` : ''}</b>
            <div className="hint">{y.outcome === 'won' ? `You dealt ${y.damage} of ${y.hp} HP and looted ${y.gold} gold.${y.showdown && y.cleared.length ? ` ${y.cleared.length} more ${y.cleared.length === 1 ? 'enemy' : 'enemies'} fell with it (${y.cleared.map((c) => c.enemy.name).join(', ')}): +${y.clearGold} gold.` : ''}` : y.outcome === 'frozen' ? 'Your weekly streak freeze covered the day. Your win streak is safe.' : `You dealt ${y.damage} of ${y.hp} HP. Nothing is lost: you just get no loot.`}</div>
          </div>
          <button onClick={dismiss} aria-label="Dismiss yesterday's result">OK</button>
        </div>
      )}

      {battle.campaign
        ? (
          <div className="campaign" data-testid="campaign">
            <WeekStrip week={battle.week} />
            <p className="hint">This week's enemies are all on the field. <b>Win</b> and the day's enemy retreats behind the boss. <b>Lose</b> and it stays, wounded, and helps the next fights. Your <b>army</b> wears survivors down every day, and <b>extra damage</b> after a win spills onto them. Beating the Sunday boss routs everyone.{battle.backlog.length > 0 && <> <b>On the field now: {battle.backlog.length}</b> (at most {BATTLE.carryCap} carry into next week).</>}</p>
          </div>
        )
        : <p className="hint" data-testid="campaign-soon">⚔️ From Monday {new Date(`${BATTLE.campaignStart}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })} the daily fight becomes a weekly campaign: the whole week's enemies stand on the field, enemies you do not finish stay and help the next ones, and a strong army clears the backlog.</p>}

      <div className="battle-today">
        <EnemyArt id={b.enemy.id} size={120} label={b.enemy.name} live defeated={b.defeated} day={b.day} />
        <div className="battle-info">
          <div className="battle-name">{b.boss && <span className="boss-tag">BOSS</span>}{b.enemy.name}</div>
          <div className="hint">{b.enemy.blurb}</div>
          <HpBar b={b} />
          {b.power.army.size > 0 && <div className="battle-army"><Warband counts={b.power.army.counts} size={26} /><span className="hint">+{Math.round(b.power.army.bonus * 100)}% from your army</span></div>}
          {b.power.pets.bonus > 0 && <div className="hint">🐾 +{Math.round(b.power.pets.bonus * 1000) / 10}% from {b.power.pets.pets + b.power.pets.mounts} pet{b.power.pets.pets + b.power.pets.mounts === 1 ? '' : 's'}{b.power.pets.mounts ? ` (${b.power.pets.mounts} mount${b.power.pets.mounts === 1 ? '' : 's'})` : ''}</div>}
          <div className="hint">
            {b.sessions} session{b.sessions === 1 ? '' : 's'}{b.tasks > 0 ? ` and ${b.tasks} task${b.tasks === 1 ? '' : 's'}` : ''} dealt <b>{b.damage}</b> damage (your hero hits ×{b.power.multiplier.toFixed(2)}).
            {' '}{b.defeated ? <b>The enemy is beaten! {b.enemy.gold} gold at midnight.</b> : <>About <b>{Math.ceil(need / b.power.multiplier)}</b> more focus minutes to win ({b.enemy.gold} gold).</>}
          </div>
        </div>
      </div>

      <div className="replay-open"><button onClick={() => setReplay(b)} data-testid="replay-today">▶ Replay today</button></div>

      <div className="battle-record" aria-label="Battle record">
        <span><b>{battle.wins}</b> won</span><span><b>{battle.losses}</b> lost</span><span>best streak <b>{battle.bestWinStreak}</b></span><span>loot <b>🪙 {battle.loot.toLocaleString()}</b></span>
      </div>

      {log.length > 0 && (
        <ul className="battle-log" aria-label="Recent battles">
          {log.map((x) => (
            <li key={x.day} className={`${x.outcome} ${x.clearedOn ? 'beaten' : ''} ${x.showdown && x.outcome === 'won' && x.cleared.length ? 'rout' : ''}`} data-day={x.day}>
              <button className="log-btn" onClick={() => setReplay(x)} aria-label={`Replay ${dayLabel(x.day)}: ${x.enemy.name}, ${WORD[x.outcome]}`} title={`${dayLabel(x.day)} · ${x.enemy.name} · ${x.damage}/${x.hp} HP · ${WORD[x.outcome]}${x.clearedOn ? ` · beaten later, on ${dayLabel(x.clearedOn)}` : ''}${x.showdown && x.cleared.length ? ` · the boss fell with ${x.cleared.length} more: ${x.cleared.map((c) => c.enemy.name).join(', ')}` : ''}${x.gold ? ` · +${x.gold} gold` : ''} · click to replay`}>
                <EnemyArt id={x.enemy.id} size={34} label={x.enemy.name} day={x.day} />
                <span className="log-icon" aria-hidden="true">{x.clearedOn ? '✅' : ICON[x.outcome]}</span>
                {x.showdown && x.outcome === 'won' && x.cleared.length > 0 && <span className="log-rout" data-testid="log-rout">👑 +{x.cleared.length}</span>}
                <small>{dayLabel(x.day).split(',')[0]}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
      {replay && <Replay b={replay} onClose={() => setReplay(null)} />}
      {!b.boss && <BossPreview b={b} today={b.day} />}
      <p className="hint">Your focus is damage: minutes × combo, plus a hit for every finished task. You fight in the best gear you own. Every Sunday is a boss: tougher and richer, and losing to it never breaks your streak. Gold now: 🪙 {gold.spendable.toLocaleString()}.</p>
    </div>
  )
}
