import { useEffect, useMemo, useState } from 'react'
import { playMusic } from '../chiptune'
import { act, activeOf, alive, startBattle, winner, type Action, type BattleEvent, type BattleState, type Fighter, type Side, type Who } from '../game/critterBattle'
import { EFFECT_INFO, MOVES, TYPES, critterName, typeMult } from '../game/critters'
import { heroPixels } from '../game/pixelHero'
import { asFighter, trainerTeam, type Trainer } from '../game/trainers'
import type { Critter } from '../game/critters'
import { playSfx } from '../sound'
import { useStore } from '../store'
import { CritterArt, TypeTag } from './CritterArt'

// Battle screens on top of the pure engine (game/critterBattle.ts): useBattle plays each turn's events one by one
// (text, HP bars, hit flashes), and TrainerBattle is the team battle with a road rival.

export const wait = (ms: number) => new Promise((r) => window.setTimeout(r, ms))
export const fighterName = (f: Fighter) => critterName(f.family, f.stage).toUpperCase()

/** Runs the engine and animates its events. `label` names a side's active critter in the text ("Wild PEBBUL"). */
export function useBattle(initial: () => BattleState, label: (v: BattleState, who: Who) => string, sendoutText?: (v: BattleState, who: Who) => string) {
  const [state, setState] = useState(initial), [shown, setShown] = useState(state)
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState(''), [fx, setFx] = useState<Partial<Record<Who, string>>>({})
  const run = async (action: Action): Promise<BattleState | null> => {
    if (busy) return null
    const { state: next, events } = act(state, action); if (!events.length) return null
    setBusy(true)
    const v: BattleState = structuredClone(state), show = () => setShown(structuredClone(v)), L = (who: Who) => label(v, who)
    const patch = (who: Who, f: (s: Side) => void) => { f(v[who]); show() }
    for (const e of events as BattleEvent[]) {
      if (e.kind === 'use') { const m = MOVES[e.move]; setMsg(`${L(e.who)} used ${m.name}!`); setFx({ [e.who]: m.power > 0 ? 'lunge' : 'glow' }); playSfx(m.power > 0 ? 'hit' : 'magic'); await wait(420) }
      else if (e.kind === 'miss') { setFx({}); setMsg('…but it missed!'); await wait(900) }
      else if (e.kind === 'damage') {
        patch(e.who, (s) => { activeOf(s).hp = e.hp }); setFx({ [e.who]: 'hit' }); if (e.who === 'me') playSfx('slash'); await wait(620); setFx({})
        if (e.mult > 1) { setMsg('A great hit! It really felt that!'); await wait(900) } else if (e.mult < 1) { setMsg('It shrugged most of it off…'); await wait(900) }
      } else if (e.kind === 'drain' || e.kind === 'heal') { patch(e.who, (s) => { activeOf(s).hp = e.hp }); setMsg(e.kind === 'drain' ? `${L(e.who)} drained ${e.amount} HP!` : `${L(e.who)} feels refreshed! 💚`); await wait(900) }
      else if (e.kind === 'drowsy') { patch(e.who, (s) => { s.drowsy = true }); setMsg(e.already ? `${L(e.who)} is already drowsy… 💤` : `${L(e.who)} grew drowsy… 💤`); await wait(1000) }
      else if (e.kind === 'weaken') { patch(e.who, (s) => { s.atk = Math.max(0.4, s.atk * 0.7) }); setMsg(`${L(e.who)}'s attacks got weaker! 😤`); await wait(900) }
      else if (e.kind === 'guard') { patch(e.who, (s) => { s.guard = true }); setMsg(`${L(e.who)} braced itself! 🛡️`); await wait(900) }
      else if (e.kind === 'guarded') { patch(e.who, (s) => { s.guard = false }); setMsg(`${L(e.who)}'s guard soaked up most of it!`); await wait(800) }
      else if (e.kind === 'doze') { setMsg(`${L(e.who)} is dozing… 💤`); await wait(1000) }
      else if (e.kind === 'floor') { setMsg(`${L(e.who)} is barely standing! Throw an orb now!`); await wait(300) }
      else if (e.kind === 'faint') { setMsg(`${L(e.who)} fainted!`); setFx({ [e.who]: 'faint' }); patch(e.who, (s) => { activeOf(s).hp = 0 }); await wait(1100); setFx({}) }
      else if (e.kind === 'sendout') { patch(e.who, (s) => { s.active = e.index; s.drowsy = false; s.guard = false; s.atk = 1 }); setFx({ [e.who]: 'sendout' }); setMsg(sendoutText ? sendoutText(v, e.who) : `Go, ${L(e.who)}!`); await wait(900); setFx({}) }
    }
    setFx({}); setState(next); setShown(next); setBusy(false)
    return next
  }
  return { state, shown, busy, msg, setMsg, fx, run }
}

/** The four moves as buttons, with how well each one matches up against the foe. */
export function MoveButtons({ f, foe, disabled, onPick }: { f: Fighter; foe: Fighter; disabled: boolean; onPick: (id: string) => void }) {
  return (
    <div className="enc-actions moves">
      {f.moves.map((id, i) => {
        const m = MOVES[id], mult = typeMult(m.type, foe.family)
        const tag = m.power <= 0 ? EFFECT_INFO[m.effect].label : mult > 1 ? 'great vs it' : mult < 1 ? 'weak vs it' : m.power >= 1.4 ? 'strong · can miss' : m.power < 0.7 ? 'gentle' : m.effect === 'drain' ? 'drains HP' : 'attack'
        return (
          <button key={id} disabled={disabled} onClick={() => onPick(id)} data-testid={`move-${i}`} data-effect={m.effect} title={m.blurb}
            style={m.type ? { ['--mt' as string]: TYPES[m.type].color } : undefined} className={m.type ? 'typed' : ''}>
            {m.power > 0 ? (m.type ? TYPES[m.type].icon : '👊') : EFFECT_INFO[m.effect].icon} {m.name} <small>{tag}</small>
          </button>
        )
      })}
    </div>
  )
}

const Pips = ({ team, testid }: { team: Fighter[]; testid?: string }) => (
  <span className="team-pips" data-testid={testid} aria-label={`${team.filter((f) => f.hp > 0).length} of ${team.length} able to fight`}>
    {team.map((f, i) => <i key={i} className={f.hp > 0 ? 'up' : 'down'} />)}
  </span>
)
export function InfoBox({ side, who, testid, children }: { side: Side; who: Who; testid?: string; children?: React.ReactNode }) {
  const f = activeOf(side)
  return (
    <div className={who === 'me' ? 'enc-my-info' : 'enc-foe-info'}>
      <b>{fighterName(f)}</b> <span>Lv{f.level}</span>{who === 'foe' && <TypeTag fam={f.family} />}
      {(side.drowsy || side.atk < 1 || side.guard) && <span className="enc-status" data-testid={who === 'foe' ? 'foe-status' : undefined}>{side.drowsy && '💤'}{side.atk < 1 && '😤'}{side.guard && '🛡️'}</span>}
      {children}
      <div className={`hpbar ${f.hp < 25 ? 'low' : f.hp < 55 ? 'mid' : ''}`} data-testid={testid} data-hp={f.hp}><i style={{ width: `${f.hp}%` }} /></div>
    </div>
  )
}

export function TrainerSprite({ t, className = '' }: { t: Trainer; className?: string }) {
  const px = useMemo(() => heroPixels(t.gear, 'ready'), [t])
  return (
    <svg className={`trainer-sprite ${className}`} viewBox={`0 0 ${px.w} ${px.h}`} shapeRendering="crispEdges" role="img" aria-label={t.name}>
      {px.rects.map((r, i) => <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill={r.fill} />)}
    </svg>
  )
}

type TPhase = 'intro' | 'fight' | 'switch' | 'won' | 'lost'
/** A team battle with a road rival: up to three critters a side, switch any time, win for the prize purse. */
export function TrainerBattle({ t, team, onDone }: { t: Trainer; team: Critter[]; onDone: () => void }) {
  const beat = useStore((s) => s.beatTrainer)
  const first = t.name.split(' ').slice(-1)[0]
  const b = useBattle(
    () => startBattle(`trainer:${t.id}`, team.map(asFighter), trainerTeam(t)),
    (v, who) => (who === 'me' ? fighterName(activeOf(v.me)) : `${first}'s ${fighterName(activeOf(v.foe))}`),
    (v, who) => (who === 'me' ? `Go, ${fighterName(activeOf(v.me))}!` : `${t.name} sent out ${fighterName(activeOf(v.foe))}!`),
  )
  const [phase, setPhase] = useState<TPhase>('intro'), [paid, setPaid] = useState(false)
  useEffect(() => { playMusic('appear', 'battle'); return () => { playMusic('route') } }, [])
  const { shown, busy, msg, setMsg, fx } = b
  const me = activeOf(shown.me), foe = activeOf(shown.foe)
  const after = (next: BattleState | null) => {
    if (!next) return
    const w = winner(next)
    if (w === 'me') { const ok = beat(t.id); setPaid(ok); setPhase('won'); playMusic('badge'); setMsg(`You beat ${t.name}! ${first}: "${t.lose}"`) }
    else if (w === 'foe') { setPhase('lost'); playMusic('escaped'); setMsg(`${t.name}: "${t.win}"`) }
    else if (next.needSwitch) { setPhase('switch'); setMsg(`Which critter will you send out?`) }
    else setMsg(`What will ${fighterName(activeOf(next.me))} do?`)
  }
  const start = () => { setPhase('fight'); setMsg(`${t.name} sent out ${fighterName(activeOf(shown.foe))}! Go, ${fighterName(me)}!`) }
  const text = phase === 'intro' ? `${t.name} the ${t.title} wants to battle! "${t.quote}"` : msg
  const [typed, setTyped] = useState('')
  useEffect(() => { let i = 0; setTyped(''); const iv = window.setInterval(() => { i++; setTyped(text.slice(0, i)); if (i >= text.length) clearInterval(iv) }, 18); return () => clearInterval(iv) }, [text])
  const canSwitch = alive(shown.me).filter((i) => i !== shown.me.active).length > 0
  return (
    <div className="encounter-backdrop" role="dialog" aria-label={`Battle with ${t.name}`} data-testid="trainer-battle">
      <div className={`encounter trainer place-${t.id}`}>
        <div className="enc-field">
          {phase !== 'intro' && <InfoBox side={shown.foe} who="foe" testid="foe-hp"><Pips team={shown.foe.team} testid="foe-pips" /></InfoBox>}
          <div className="enc-pad foe" />
          {(phase === 'intro' || phase === 'won' || phase === 'lost') && <TrainerSprite t={t} className={phase === 'intro' ? 'enter' : 'back'} />}
          {phase !== 'intro' && phase !== 'won' && <div className={`enc-foe ${fx.foe ?? ''}`} key={`f${shown.foe.active}`}><CritterArt fam={foe.family} stage={foe.stage} size={120} /></div>}
          <div className="enc-pad me" />
          {phase !== 'intro' && phase !== 'lost' && <div className={`enc-mine ${fx.me ?? ''} ${me.hp <= 0 ? 'tired' : ''}`} key={`m${shown.me.active}`} data-testid="my-critter"><CritterArt fam={me.family} stage={me.stage} shiny={me.shiny} size={132} /></div>}
          {phase !== 'intro' && <InfoBox side={shown.me} who="me" testid="my-hp"><Pips team={shown.me.team} testid="my-pips" /></InfoBox>}
        </div>
        <div className="enc-box">
          <p className="enc-text" data-testid="enc-text">{typed}<span className="caret">▼</span></p>
          {phase === 'intro' && (
            <div className="enc-actions">
              <div className="trainer-teams"><span>Your team:</span>{team.map((c) => <CritterArt key={c.id} fam={c.family} stage={c.stage} shiny={c.shiny} size={34} />)}<span>vs</span>{t.team.map((_, i) => <span key={i} className="orb-dot" />)}</div>
              <button onClick={onDone}>Not now</button>
              <button className="primary" onClick={start} data-testid="trainer-start">⚔️ Battle!</button>
            </div>
          )}
          {phase === 'fight' && (
            <>
              <MoveButtons f={me} foe={foe} disabled={busy} onPick={async (id) => after(await b.run({ move: id }))} />
              <div className="enc-actions">
                <button disabled={busy || !canSwitch} onClick={() => { setPhase('switch'); setMsg('Switch to which critter?') }} data-testid="switch-btn">🔄 Switch</button>
                <button disabled={busy} onClick={() => { setPhase('lost'); playMusic('escaped'); setMsg(`You gave up. ${t.name}: "${t.win}"`) }}>🏳️ Give up</button>
              </div>
            </>
          )}
          {phase === 'switch' && (
            <div className="enc-actions">
              {shown.me.team.map((f, i) => (
                <button key={i} disabled={busy || f.hp <= 0 || i === shown.me.active} onClick={async () => { setPhase('fight'); after(await b.run({ switchTo: i })) }} data-testid={`switch-${i}`}>
                  <CritterArt fam={f.family} stage={f.stage} shiny={f.shiny} size={26} /> {critterName(f.family, f.stage)} <small>Lv{f.level} · {f.hp > 0 ? `${f.hp}% HP` : 'fainted'}</small>
                </button>
              ))}
              {!shown.needSwitch && <button onClick={() => { setPhase('fight'); setMsg(`What will ${fighterName(me)} do?`) }}>Back</button>}
            </div>
          )}
          {(phase === 'won' || phase === 'lost') && (
            <div className="enc-actions">
              {phase === 'won' && <p className="trainer-prize" data-testid="trainer-prize">{paid ? <>🏆 Prize: <b>🪙 {t.prize} gold</b></> : 'Already beaten.'}</p>}
              {phase === 'lost' && <p className="hint learn-note">Your critters need rest. Every focus minute levels them up: come back stronger!</p>}
              <button className="primary" onClick={onDone} data-testid="trainer-done">{phase === 'won' ? 'Collect & continue' : 'Back to the road'}</button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
