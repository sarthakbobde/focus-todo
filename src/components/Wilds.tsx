import { useEffect, useMemo, useState } from 'react'
import { musicEnabled, nowPlaying, onMusicChange, playMusic, setMusicEnabled, stopMusic } from '../chiptune'
import { critterPixels } from '../game/critterArt'
import {
  BEATS, DEX_SIZE, EVOLVE_AT, FAMILIES, GYMS, ORBS, TYPES, catchChance, critterName, dexNo, family, fightPower, gymBlock, minutesForLevels, wildsOf, wobbles, throwHolds,
  type Critter, type Encounter, type Gym,
} from '../game/critters'
import { LANDMARKS } from '../game/journey'
import { heroPixels } from '../game/pixelHero'
import { useGame } from '../game/useGame'
import { useStore } from '../store'

// The tall grass: wild critters from your focus sessions, the orb throw, your party, evolutions, the dex and the gyms.

const EVO_KEY = 'focus-todo-evolutions-seen' // per device: the stage you last watched each critter at, so an evolution plays once
const readEvo = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(EVO_KEY) ?? '{}') } catch { return {} } }
const writeEvo = (m: Record<string, number>) => { try { localStorage.setItem(EVO_KEY, JSON.stringify(m)) } catch { /* fine */ } }
const placeName = (id: string) => LANDMARKS.find((l) => l.id === id)?.name ?? id
const hm = (m: number) => { const h = Math.floor(m / 60), r = Math.round(m % 60); return h ? `${h} h ${r} min` : `${r} min` }

export function CritterArt({ fam, stage, shiny = false, size = 64, silhouette = false, className = '' }: { fam: string; stage: number; shiny?: boolean; size?: number; silhouette?: boolean; className?: string }) {
  const px = useMemo(() => critterPixels(fam, stage, shiny), [fam, stage, shiny])
  return (
    <svg viewBox={`0 0 ${px.w} ${px.h}`} width={size * (px.w / px.h)} height={size} shapeRendering="crispEdges" className={`critter-art ${className}`} role="img" aria-label={silhouette ? 'Unknown critter' : critterName(fam, stage)}>
      {px.rects.map((r, i) => <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill={silhouette ? '#2a2438' : r.fill} />)}
    </svg>
  )
}
const TypeTag = ({ fam }: { fam: string }) => { const t = family(fam)?.type; return t ? <span className="type-tag" style={{ background: TYPES[t].color }}>{TYPES[t].icon} {TYPES[t].name}</span> : null }

function MusicButton() {
  const [on, setOn] = useState(musicEnabled()), [, force] = useState(0)
  useEffect(() => onMusicChange(() => force((x) => x + 1)), [])
  return (
    <button className="music-btn" data-testid="music-toggle" aria-pressed={on} title={on ? 'Music on (click to mute)' : 'Music off'}
      onClick={() => { const v = !on; setMusicEnabled(v); setOn(v); if (v) playMusic('route') }}>
      {on ? (nowPlaying() ? '🎵' : '🎶') : '🔇'} <span>{on ? 'Music' : 'Muted'}</span>
    </button>
  )
}

type Phase = 'intro' | 'choose' | 'throw' | 'wobble' | 'caught' | 'escaped'
/** The encounter screen, handheld style: the wild critter on its grass pad, your hero's back, a text box and the orbs. */
function EncounterScreen({ e, onClose }: { e: Encounter; onClose: () => void }) {
  const g = useGame(), throwOrb = useStore((s) => s.throwOrb), stance = useStore((s) => s.settings.stance), face = useStore((s) => s.settings.face)
  const [phase, setPhase] = useState<Phase>('intro'), [orb, setOrb] = useState(0), [wob, setWob] = useState(0), [text, setText] = useState('')
  const name = critterName(e.family, e.stage).toUpperCase()
  const hero = useMemo(() => heroPixels(g.equipped, stance, face), [g.equipped, stance, face])
  // typewriter text box
  const full = phase === 'intro' ? `${e.shiny ? '✨ A SHINY ' : 'A wild '}${name} appeared!` : phase === 'choose' ? `What will you throw?` : phase === 'throw' || phase === 'wobble' ? `You threw a ${ORBS.find((o) => o.cost === orb)!.name}!` : phase === 'caught' ? `Gotcha! ${name} was caught!` : `Oh no! ${name} broke free and ran away!`
  useEffect(() => {
    let i = 0; setText('')
    const t = window.setInterval(() => { i++; setText(full.slice(0, i)); if (i >= full.length) clearInterval(t) }, 22)
    return () => clearInterval(t)
  }, [full])
  useEffect(() => { playMusic('appear', 'battle'); const t = window.setTimeout(() => setPhase('choose'), 1500); return () => { clearTimeout(t); playMusic('route') } }, [])
  const doThrow = (cost: number) => {
    if (!throwOrb(e.id, cost)) return
    setOrb(cost); setPhase('throw')
    window.setTimeout(() => { setPhase('wobble'); let n = 0; const t = window.setInterval(() => { n++; setWob(n); if (n >= shakesFor(cost)) { clearInterval(t); window.setTimeout(() => { const ok = throwHolds(e, cost); setPhase(ok ? 'caught' : 'escaped'); playMusic(ok ? 'caught' : 'escaped') }, 450) } }, 650) }, 700)
  }
  const shakesFor = (cost: number) => wobbles(e, cost)
  const gold = g.gold.spendable
  return (
    <div className="encounter-backdrop" role="dialog" aria-label={`Wild ${name}`} data-testid="encounter">
      <div className={`encounter ${e.shiny ? 'shiny' : ''} place-${e.place}`}>
        <div className="enc-field">
          <div className="enc-foe-info"><b>{name}</b> <span>Lv{e.level}</span><TypeTag fam={e.family} /></div>
          <div className="enc-pad foe" />
          <div className={`enc-foe ${phase === 'intro' ? 'enter' : ''} ${phase === 'throw' ? 'absorb' : ''} ${phase === 'wobble' || phase === 'caught' ? 'gone' : ''} ${phase === 'escaped' ? 'flee' : ''}`}>
            <CritterArt fam={e.family} stage={e.stage} shiny={e.shiny} size={120} />
            {e.shiny && phase === 'intro' && <span className="shiny-burst" aria-hidden="true">✨</span>}
          </div>
          {(phase === 'throw' || phase === 'wobble' || phase === 'caught') && (
            <div className={`enc-orb ${phase === 'throw' ? 'flying' : ''} ${phase === 'wobble' ? `wobble w${wob % 2}` : ''} ${phase === 'caught' ? 'clicked' : ''}`} style={{ ['--orb' as string]: ORBS.find((o) => o.cost === orb)!.color }} aria-hidden="true" />
          )}
          {phase === 'caught' && <div className="enc-stars" aria-hidden="true">★ ★ ★</div>}
          <div className="enc-pad me" />
          <svg className="enc-hero" viewBox={`0 0 ${hero.w} ${hero.h}`} width={120} height={120 * hero.h / hero.w} shapeRendering="crispEdges" aria-hidden="true">{hero.rects.map((r, i) => <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill={r.fill} />)}</svg>
        </div>
        <div className="enc-box">
          <p className="enc-text" data-testid="enc-text">{text}<span className="caret">▼</span></p>
          {phase === 'choose' && (
            <div className="enc-actions">
              {ORBS.map((o) => {
                const ok = o.cost <= gold
                return (
                  <button key={o.id} disabled={!ok} onClick={() => doThrow(o.cost)} data-testid={`orb-${o.id}`} title={ok ? '' : `Needs ${o.cost} gold`}>
                    <span className="orb-dot" style={{ background: o.color }} /> {o.name} <small>{o.cost ? `🪙${o.cost}` : 'free'} · {Math.round(catchChance(e, o.cost) * 100)}%</small>
                  </button>
                )
              })}
              <button className="enc-run" onClick={onClose}>Run</button>
            </div>
          )}
          {(phase === 'caught' || phase === 'escaped') && (
            <div className="enc-actions"><button className="primary" onClick={onClose} data-testid="enc-done">{phase === 'caught' ? `Welcome, ${critterName(e.family, e.stage)}!` : 'Oh well. Next time!'}</button></div>
          )}
        </div>
      </div>
    </div>
  )
}

/** "What? SPROUTLE is evolving!" — plays once per device when a critter has grown into its next form. */
function Evolution({ c, from, onDone }: { c: Critter; from: number; onDone: () => void }) {
  const [phase, setPhase] = useState<'flash' | 'done'>('flash')
  useEffect(() => { playMusic('evolve'); const t = window.setTimeout(() => setPhase('done'), 3600); return () => clearTimeout(t) }, [])
  return (
    <div className="encounter-backdrop" role="dialog" aria-label="Evolution" data-testid="evolution">
      <div className="evolution">
        <div className={`evo-stage ${phase}`}>
          <span className="evo-old"><CritterArt fam={c.family} stage={from} shiny={c.shiny} size={130} /></span>
          <span className="evo-new"><CritterArt fam={c.family} stage={c.stage} shiny={c.shiny} size={130} /></span>
        </div>
        <p className="enc-text">{phase === 'flash' ? `What? ${critterName(c.family, from).toUpperCase()} is evolving!` : `Congratulations! ${critterName(c.family, from)} evolved into ${critterName(c.family, c.stage).toUpperCase()}!`}</p>
        {phase === 'done' && <button className="primary" onClick={onDone} data-testid="evo-done">Amazing!</button>}
      </div>
    </div>
  )
}

/** A gym fight: your lead against the leader's ace. The outcome is already decided by the levels; this is the show. */
function GymFight({ gym, lead, onDone }: { gym: Gym; lead: Critter; onDone: (won: boolean) => void }) {
  const challenge = useStore((s) => s.challengeGym)
  const [t, setT] = useState(0), [won, setWon] = useState<boolean | null>(null)
  const p = fightPower(lead, gym), foeStage = gym.level >= EVOLVE_AT[1] ? 2 : gym.level >= EVOLVE_AT[0] ? 1 : 0
  useEffect(() => {
    playMusic('battle')
    let n = 0; const iv = window.setInterval(() => { n++; setT(n); if (n >= 5) { clearInterval(iv); const ok = challenge(gym.id); setWon(ok); playMusic(ok ? 'badge' : 'escaped', 'route') } }, 700)
    return () => clearInterval(iv)
  }, [challenge, gym.id])
  const foeHp = won ? 0 : Math.max(8, 100 - t * 18), myHp = Math.max(won === false ? 0 : 20, 100 - t * Math.max(4, (gym.level - p + 12) * 1.2))
  return (
    <div className="encounter-backdrop" role="dialog" aria-label={`Gym battle with ${gym.leader}`} data-testid="gym-fight">
      <div className="encounter gym">
        <div className="enc-field">
          <div className="enc-foe-info"><b>{critterName(gym.ace, foeStage).toUpperCase()}</b> <span>Lv{gym.level}</span><div className="hpbar"><i style={{ width: `${foeHp}%` }} /></div></div>
          <div className="enc-pad foe" />
          <div className={`enc-foe ${t % 2 ? 'hit' : ''} ${won ? 'faint' : ''}`}><CritterArt fam={gym.ace} stage={foeStage} size={110} /></div>
          <div className="enc-pad me" />
          <div className={`enc-mine ${t % 2 ? '' : 'lunge'}`}><CritterArt fam={lead.family} stage={lead.stage} shiny={lead.shiny} size={110} /></div>
          <div className="enc-my-info"><b>{critterName(lead.family, lead.stage).toUpperCase()}</b> <span>Lv{lead.level}</span><div className="hpbar"><i style={{ width: `${myHp}%` }} /></div></div>
        </div>
        <div className="enc-box">
          <p className="enc-text">{won == null ? `${gym.leader}: "${gym.quote}"` : won ? `You beat ${gym.leader}! You earned the ${gym.badge} and 🪙 ${gym.gold} gold!` : `${gym.leader} won this time. Train a little more!`}</p>
          {won != null && <div className="enc-actions"><button className="primary" onClick={() => onDone(won)} data-testid="gym-done">{won ? `${gym.icon} Take the badge` : 'Back'}</button></div>}
        </div>
      </div>
    </div>
  )
}

export function Wilds() {
  const sessions = useStore((s) => s.sessions), unlocks = useStore((s) => s.unlocks), setLead = useStore((s) => s.setLead)
  const g = useGame()
  const w = useMemo(() => wildsOf(sessions, unlocks), [sessions, unlocks])
  const [open, setOpen] = useState<Encounter | null>(null), [fight, setFight] = useState<Gym | null>(null), [view, setView] = useState<'party' | 'dex' | 'gyms'>('party')
  const [evoSeen, setEvoSeen] = useState(readEvo)
  const evolving = w.party.find((c) => evoSeen[c.id] != null && c.stage > evoSeen[c.id])
  // remember the stage of newly caught critters without playing an evolution for them
  useEffect(() => {
    const fresh = w.party.filter((c) => evoSeen[c.id] == null)
    if (fresh.length) { const m = { ...evoSeen }; for (const c of fresh) m[c.id] = c.stage; writeEvo(m); setEvoSeen(m) }
  }, [w.party, evoSeen])
  useEffect(() => { if (musicEnabled()) playMusic('route'); return () => stopMusic() }, [])

  return (
    <div className="panel wilds" data-testid="wilds">
      <div className="forest-head">
        <h3>Tall grass</h3>
        <span className="hint"><b>{w.caught.size}</b> / {DEX_SIZE} caught · <b>{w.badges.length}</b> / {GYMS.length} badges <MusicButton /></span>
      </div>
      <p className="hint wilds-intro">Every focus session of 10+ minutes rustles the grass where your hero stands on the road. Throw an orb before it runs off (3 days). Longer sessions leave critters drowsier and easier to catch.</p>

      <div className="grass-row" data-testid="grass">
        {w.pending.length === 0 && <div className="grass-empty">🌾 The grass is still. Finish a focus session and something will stir…</div>}
        {w.pending.slice(0, 8).map((e) => (
          <button key={e.id} className={`grass-patch ${e.shiny ? 'sparkle' : ''}`} onClick={() => setOpen(e)} data-testid="grass-patch" title={`Near ${placeName(e.place)}`}>
            <span className="rustle" aria-hidden="true">🌿🌿🌿</span>
            <small>Something near<br /><b>{placeName(e.place)}</b></small>
          </button>
        ))}
        {w.pending.length > 8 && <span className="hint">+{w.pending.length - 8} more</span>}
      </div>

      <div className="seg shop-tabs" role="tablist">
        {(['party', 'dex', 'gyms'] as const).map((v) => <button key={v} role="tab" aria-selected={view === v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>{v === 'party' ? `Party ${w.party.length}` : v === 'dex' ? `Critterdex ${w.caught.size}/${DEX_SIZE}` : `Gyms ${w.badges.length}/${GYMS.length}`}</button>)}
      </div>

      {view === 'party' && (
        <div className="party-grid" data-testid="party">
          {w.party.length === 0 && <p className="hint">No critters yet. Check the tall grass above after your next session.</p>}
          {w.party.map((c) => {
            const isLead = w.lead?.id === c.id, d = c.level - c.baseLevel, span = minutesForLevels(d + 1) - minutesForLevels(d), into = c.xpMinutes - minutesForLevels(d)
            const nextEvo = EVOLVE_AT.find((l) => l > c.level && c.stage < 2)
            return (
              <div key={c.id} className={`critter-card ${isLead ? 'lead' : ''} ${c.shiny ? 'shiny' : ''}`} data-testid="critter">
                <CritterArt fam={c.family} stage={c.stage} shiny={c.shiny} size={64} />
                <div className="cc-name">{c.shiny && '✨'}{critterName(c.family, c.stage)} <span className="cc-lv">Lv{c.level}</span></div>
                <TypeTag fam={c.family} />
                <div className="meter" title={`${Math.max(0, Math.round(span - into))} focus min to Lv${c.level + 1}`}><div style={{ width: `${Math.min(100, (into / span) * 100)}%` }} /></div>
                <small className="hint">{c.level >= 100 ? 'Max level' : `${hm(c.nextLevelIn)} to Lv${c.level + 1}`}{nextEvo ? ` · evolves at Lv${nextEvo}` : ''}</small>
                {isLead ? <span className="lead-tag">★ Lead</span> : <button className="cc-lead" onClick={() => setLead(c.id)}>Make lead</button>}
              </div>
            )
          })}
        </div>
      )}

      {view === 'dex' && (
        <div className="dex-grid" data-testid="dex">
          {FAMILIES.flatMap((f) => [0, 1, 2].map((st) => {
            const k = `${f.id}:${st}`, got = w.caught.has(k), seen = w.seen.has(k)
            return (
              <div key={k} className={`dex-cell ${got ? 'got' : seen ? 'seen' : 'unknown'}`} title={got ? `${f.names[st]} · ${f.blurb}` : seen ? `${f.names[st]} (seen)` : '???'}>
                <small>#{String(dexNo(f.id, st)).padStart(3, '0')}</small>
                {got || seen ? <CritterArt fam={f.id} stage={st} size={40} silhouette={!got} /> : <span className="dex-q">?</span>}
                <span className="dex-name">{got || seen ? f.names[st] : '???'}</span>
              </div>
            )
          }))}
        </div>
      )}

      {view === 'gyms' && (
        <div className="gym-list" data-testid="gyms">
          {GYMS.map((gy) => {
            const block = gymBlock(gy, w.lead, g.xp.focusMinutes, w.badges), won = w.badges.some((b) => b.id === gy.id)
            const adv = w.lead && (() => { const t = family(w.lead.family)!.type; return BEATS[t].includes(gy.type) ? 'strong' : BEATS[gy.type].includes(t) ? 'weak' : null })()
            return (
              <div key={gy.id} className={`gym-row ${won ? 'won' : ''}`} data-testid={`gym-${gy.id}`}>
                <span className={`badge-icon ${won ? 'got' : ''}`} aria-hidden="true">{gy.icon}</span>
                <div className="gym-info">
                  <b>{gy.leader}</b> <span className="hint">{gy.title} · {placeName(gy.at)}</span>
                  <div className="hint">{TYPES[gy.type].icon} {TYPES[gy.type].name} type · ace Lv{gy.level} · prize {gy.badge} + 🪙{gy.gold}{adv && !won ? ` · your lead is ${adv === 'strong' ? 'strong (+6)' : 'weak (−6)'} here` : ''}</div>
                </div>
                {won ? <span className="lead-tag">Badge ✓</span> : <button className="primary" disabled={!!block} title={block ?? 'You are ready!'} onClick={() => setFight(gy)}>{block ? block : 'Challenge!'}</button>}
              </div>
            )
          })}
        </div>
      )}

      {open && <EncounterScreen key={open.id} e={open} onClose={() => setOpen(null)} />}
      {!open && !fight && evolving && <Evolution c={evolving} from={evoSeen[evolving.id]} onDone={() => { const m = { ...evoSeen, [evolving.id]: evolving.stage }; writeEvo(m); setEvoSeen(m); playMusic('route') }} />}
      {fight && w.lead && <GymFight gym={fight} lead={w.lead} onDone={() => setFight(null)} />}
    </div>
  )
}
