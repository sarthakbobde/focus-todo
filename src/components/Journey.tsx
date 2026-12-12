import { useEffect, useMemo, useRef, useState } from 'react'
import { LANDMARKS, LOOT, RELICS, ROAD_LENGTH, WAYPOINTS, journeyAt, newlyReached, relicBonusText, relicsFound, trail, type Landmark } from '../game/journey'
import { potion, species } from '../game/petTypes'
import { Wilds } from './Wilds'
import { TRAINERS, beatenTrainers, trainerState } from '../game/trainers'
import { wildsOf } from '../game/critters'
import { critterPixels } from '../game/critterArt'
import { critterSprite } from './critterSprite'
import { heroPixels } from '../game/pixelHero'
import { useGame } from '../game/useGame'
import { analyzeSessions } from '../game/xp'
import { sessionDay } from '../reports/compute'
import { playSfx } from '../sound'
import { useStore } from '../store'

// The Long Road: a map where every focused minute is a step. Your hero walks there from wherever you last saw them.
const SEEN_KEY = 'focus-todo-journey-seen' // per device: where you last watched the hero stand, so a visit can replay the walk
const readSeen = () => { try { const v = Number(localStorage.getItem(SEEN_KEY)); return Number.isFinite(v) && v > 0 ? v : null } catch { return null } }
const writeSeen = (m: number) => { try { localStorage.setItem(SEEN_KEY, String(Math.floor(m))) } catch { /* fine */ } }
const hm = (m: number) => { const h = Math.floor(m / 60), r = Math.round(m % 60); return h ? `${h} h ${r} min` : `${r} min` }
const line = (pts: [number, number][]) => pts.map((p) => p.join(',')).join(' ')

const tally = (names: string[]) => { const m = new Map<string, number>(); for (const n of names) m.set(n, (m.get(n) ?? 0) + 1); return [...m].map(([n, c]) => (c > 1 ? `${c}× ${n}` : n)) }

/** Everything a landmark pays on arrival: gold, XP, a pack for the pet stable, and (on the first lap) a relic. */
function Rewards({ l, relic = true }: { l: Landmark; relic?: boolean }) {
  const pack = LOOT[l.id], r = RELICS[l.id]
  if (!pack && !l.gold) return null
  const eggs = tally((pack?.eggs ?? []).map((e) => (e ? `${species(e)?.name ?? e} egg` : 'Mystery egg')))
  const potions = tally((pack?.potions ?? []).map((p) => (p ? `${potion(p)?.name ?? p} potion` : 'Random potion')))
  return (
    <div className="rewards" data-testid={`rewards-${l.id}`}>
      <span className="rw rw-gold">🪙 {l.gold.toLocaleString()} gold</span>
      <span className="rw rw-xp">✨ {l.gold.toLocaleString()} XP</span>
      {eggs.map((e) => <span key={e} className="rw">🥚 {e}</span>)}
      {potions.map((p) => <span key={p} className="rw">🧪 {p}</span>)}
      {pack?.treats ? <span className="rw">🍖 {pack.treats} treats</span> : null}
      {relic && r && <span className="rw rw-relic" title={r.blurb}>{r.icon} {r.name} <small>{relicBonusText(r)}</small></span>}
    </div>
  )
}

/** Relics: found once each, kept forever, and they add to the hero's stats (Hero tab). */
function RelicShelf({ minutes }: { minutes: number }) {
  const { found, bonus } = relicsFound(minutes), have = new Set(found.map((r) => r.landmark.id))
  return (
    <div className="panel relic-shelf" data-testid="relic-shelf">
      <div className="forest-head"><h3>Relics</h3><span className="hint"><b>{found.length}</b> of {Object.keys(RELICS).length} · +{bonus.strength} Strength · +{bonus.focus} Focus · +{bonus.resolve} Resolve</span></div>
      <div className="relic-grid">
        {LANDMARKS.filter((l) => RELICS[l.id]).map((l) => {
          const r = RELICS[l.id], ok = have.has(l.id)
          return (
            <div key={l.id} className={`relic ${ok ? 'found' : 'locked'}`} title={ok ? r.blurb : `Found at ${l.name}`} data-testid={`relic-${l.id}`}>
              <span className="relic-icon" aria-hidden="true">{ok ? r.icon : '❔'}</span>
              <b>{ok ? r.name : '???'}</b>
              <small>{relicBonusText(r)}</small>
              {!ok && <small className="hint">at {l.name}</small>}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function Decor() {
  return (
    <g aria-hidden="true">
      {/* meadow, woods and home */}
      <ellipse cx="190" cy="545" rx="200" ry="95" fill="#c4dd95" />
      {[[215, 470], [245, 455], [280, 468], [300, 450], [195, 452], [262, 432], [320, 470]].map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y})`}><rect x="-2" y="14" width="4" height="8" fill="#6b4423" /><path d="M0 -14 L13 16 L-13 16 Z" fill={i % 2 ? '#3f8f3a' : '#2f7a33'} /><path d="M0 -14 L5 -2 L-5 -2 Z" fill="#5fae4f" /></g>
      ))}
      {/* Mirror Lake */}
      <ellipse cx="430" cy="590" rx="78" ry="30" fill="#5fb3dd" /><ellipse cx="430" cy="586" rx="66" ry="22" fill="#7cc8ec" /><path d="M395 583 h22 M440 592 h26" stroke="#d9f3ff" strokeWidth="3" strokeLinecap="round" />
      {/* the mill's fields */}
      {[0, 1, 2, 3].map((i) => <rect key={i} x={560 + i * 22} y="525" width="18" height="44" rx="3" fill={i % 2 ? '#e8c35a' : '#f0d276'} transform="skewX(-12)" />)}
      {/* Misty Peaks */}
      {[[790, 470, 70], [860, 470, 90], [925, 470, 60], [830, 470, 55]].map(([x, y, h], i) => (
        <g key={i}><path d={`M${x - h * 0.8} ${y} L${x} ${y - h} L${x + h * 0.8} ${y} Z`} fill={i % 2 ? '#8b96a6' : '#a3adbb'} /><path d={`M${x - h * 0.25} ${y - h * 0.68} L${x} ${y - h} L${x + h * 0.25} ${y - h * 0.68} L${x + h * 0.08} ${y - h * 0.62} L${x - h * 0.08} ${y - h * 0.7} Z`} fill="#fff" /></g>
      ))}
      {/* Dunes of Delay */}
      <ellipse cx="610" cy="318" rx="150" ry="58" fill="#f1d08a" /><path d="M500 320 q40 -22 80 0 M600 300 q40 -22 80 0 M560 350 q35 -18 70 0" stroke="#d9b062" strokeWidth="4" fill="none" />
      {[[560, 296], [700, 330], [610, 352]].map(([x, y], i) => <g key={i} transform={`translate(${x} ${y})`}><rect x="-3" y="-16" width="6" height="22" rx="3" fill="#3f8f3a" /><rect x="-11" y="-10" width="5" height="10" rx="2.5" fill="#3f8f3a" /><rect x="6" y="-13" width="5" height="9" rx="2.5" fill="#3f8f3a" /></g>)}
      {/* Emberfall Rift */}
      <ellipse cx="350" cy="322" rx="118" ry="48" fill="#5a2a22" /><path className="lava-cracks" d="M260 318 l30 -8 l22 14 l28 -10 l30 12 l26 -6 l30 8 M300 340 l26 -6 l30 6 M330 300 l18 6 l22 -4" stroke="#ff7a1a" strokeWidth="4" fill="none" strokeLinecap="round" />
      {/* the sky */}
      {[[130, 120, 70], [290, 60, 60], [520, 60, 85], [760, 190, 60], [940, 150, 55], [620, 230, 40]].map(([x, y, r], i) => (
        <g key={i} className="map-cloud" style={{ animationDelay: `${-i * 3}s` }}><ellipse cx={x} cy={y} rx={r} ry={r * 0.38} fill="#fff" opacity=".85" /><ellipse cx={x - r * 0.35} cy={y - r * 0.16} rx={r * 0.45} ry={r * 0.3} fill="#fff" opacity=".9" /></g>
      ))}
      {/* the castle and the moon */}
      <g transform="translate(380 70)"><rect x="-30" y="0" width="60" height="34" fill="#d7dbe6" /><rect x="-38" y="-18" width="16" height="52" fill="#c3c8d6" /><rect x="22" y="-18" width="16" height="52" fill="#c3c8d6" /><path d="M-38 -18 l8 -14 l8 14 Z M22 -18 l8 -14 l8 14 Z" fill="#7a5bd6" /><rect x="-7" y="16" width="14" height="18" rx="7" fill="#6b4423" /></g>
      <circle cx="935" cy="45" r="26" fill="#fff6c9" /><circle cx="947" cy="38" r="22" fill="#efe2bf" />
      {/* compass */}
      <g transform="translate(940 585)" opacity=".75"><circle r="30" fill="none" stroke="#8a6a44" strokeWidth="2" /><path d="M0 -26 L6 0 L0 26 L-6 0 Z" fill="#8a6a44" /><path d="M-26 0 L0 -6 L26 0 L0 6 Z" fill="#b8956a" /><text y="-34" textAnchor="middle" fontSize="13" fontWeight="700" fill="#8a6a44">N</text></g>
    </g>
  )
}

function HeroOnMap({ x, y, walking }: { x: number; y: number; walking: boolean }) {
  const g = useGame(), stance = useStore((s) => s.settings.stance), face = useStore((s) => s.settings.face)
  const px = useMemo(() => heroPixels(g.equipped, stance, face), [g.equipped, stance, face])
  const w = 78, h = (w * px.h) / px.w
  const sessions = useStore((s) => s.sessions), unlocks = useStore((s) => s.unlocks)
  const lead = useMemo(() => wildsOf(sessions, unlocks).lead, [sessions, unlocks])
  const cpx = useMemo(() => (lead ? critterPixels(lead.family, lead.stage, lead.shiny) : null), [lead])
  return (
    <g transform={`translate(${x} ${y})`} data-testid="journey-hero">
      <ellipse cx="0" cy="2" rx="18" ry="6" fill="rgba(0,0,0,.25)" />
      {cpx && ( // your lead critter tags along behind the hero
        <g className={walking ? 'walker walking follower' : 'walker follower'} data-testid="journey-follower">
          <ellipse cx="-30" cy="4" rx="12" ry="4" fill="rgba(0,0,0,.2)" />
          {lead && critterSprite(lead.family, lead.stage, lead.shiny)
            ? <image x={-50} y={-30} width={40} height={36} href={critterSprite(lead.family, lead.stage, lead.shiny)} style={{ imageRendering: 'pixelated' }} />
            : <svg x={-50} y={-30} width={40} height={36} viewBox={`0 0 ${cpx.w} ${cpx.h}`} shapeRendering="crispEdges">
                {cpx.rects.map((r, i) => <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill={r.fill} />)}
              </svg>}
        </g>
      )}
      <g className={walking ? 'walker walking' : 'walker'}>
        <svg x={-w / 2} y={-h + 6} width={w} height={h} viewBox={`0 0 ${px.w} ${px.h}`} shapeRendering="crispEdges">
          {px.rects.map((r, i) => <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill={r.fill} />)}
        </svg>
      </g>
    </g>
  )
}

export function Journey() {
  const g = useGame(), sessions = useStore((s) => s.sessions), tz = useStore((s) => s.settings.timeZone)
  const total = g.xp.focusMinutes
  const unlocksAll = useStore((st) => st.unlocks), beatenT = beatenTrainers(unlocksAll)
  const today = useMemo(() => analyzeSessions(sessions).rows.filter((r) => sessionDay(r.session, tz) === g.today).reduce((a, r) => a + r.minutes, 0), [sessions, tz, g.today])
  const [shown, setShown] = useState(() => { const seen = readSeen(); return seen != null && seen < total ? seen : total })
  const [walking, setWalking] = useState(false)
  const [chapters, setChapters] = useState<Landmark[]>([])
  const [picked, setPicked] = useState<Landmark | null>(null)
  const from = useRef(shown)

  // Replay the walk since your last visit, then show the chapters it unlocked.
  useEffect(() => {
    const start = from.current, end = total
    if (end <= start) { setShown(end); writeSeen(end); return }
    const dur = Math.min(3500, 1200 + (end - start) * 8), t0 = performance.now()
    let raf = 0
    setWalking(true)
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / dur), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2
      setShown(start + (end - start) * e)
      if (k < 1) raf = requestAnimationFrame(tick)
      else { setWalking(false); writeSeen(end); from.current = end; const got = newlyReached(start, end); if (got.length) { setChapters(got); playSfx('victory') } }
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [total])

  const s = journeyAt(shown), final = journeyAt(total)
  const knownAll = final.lap > 1
  const nextIdx = final.next ? LANDMARKS.indexOf(final.next) : LANDMARKS.length
  const lapStart = (final.lap - 1) * ROAD_LENGTH
  const walked = trail(0, Math.max(0, shown - lapStart))
  const todayFrom = Math.max(0, total - today - lapStart), todayTrail = today > 0 && shown >= total ? trail(todayFrom, total - lapStart) : null
  const travelled = total - from.current // while walking, from.current is still where the walk started

  return (
    <section className="journey-page" data-testid="journey">
      <div className="journey-main">
      <div className="panel journey-panel">
        <div className="forest-head">
          <h3>The Long Road</h3>
          <span className="hint"><b>{hm(total)}</b> walked{final.lap > 1 && <> · <span className="lap-badge">Lap {final.lap} ★</span></>}</span>
        </div>
        <div className="journey-map">
          <svg viewBox="0 0 1000 640" role="img" aria-label={`Map of the road. You are ${final.next ? `between ${final.at.name} and ${final.next.name}` : `at ${final.at.name}`}.`}>
            <defs>
              <radialGradient id="parch" cx="50%" cy="45%" r="75%"><stop offset="0" stopColor="#f6ecd0" /><stop offset=".75" stopColor="#ecdcb2" /><stop offset="1" stopColor="#d9c08a" /></radialGradient>
              <filter id="fog" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="14" /></filter>
              <filter id="glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
            </defs>
            <rect width="1000" height="640" fill="url(#parch)" />
            <Decor />
            <polyline points={line(WAYPOINTS.map((w) => [w.x, w.y]))} fill="none" stroke="#8a6a44" strokeWidth="5" strokeDasharray="2 11" strokeLinecap="round" strokeLinejoin="round" opacity=".7" />
            <polyline points={line(walked)} fill="none" stroke="#f4b400" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" filter="url(#glow)" data-testid="journey-walked" />
            {todayTrail && <polyline className="today-trail" points={line(todayTrail)} fill="none" stroke="#fff3b0" strokeWidth="4" strokeDasharray="8 8" strokeLinecap="round" strokeLinejoin="round" />}
            {LANDMARKS.map((l, i) => {
              const reached = knownAll || i < nextIdx, isNext = !knownAll && i === nextIdx, hidden = !reached && !isNext
              return (
                <g key={l.id} className={`landmark ${reached ? 'reached' : isNext ? 'next' : 'hidden'}`} transform={`translate(${l.x} ${l.y})`} onClick={() => reached && setPicked(l)} data-testid={`landmark-${l.id}`} data-state={reached ? 'reached' : isNext ? 'next' : 'hidden'}>
                  {isNext && <circle className="next-ring" r="36" fill="none" stroke="#f4b400" strokeWidth="3" strokeDasharray="6 6" />}
                  <circle r="27" fill={reached ? '#fff8e3' : '#e6d7b0'} stroke={reached ? '#c99a0a' : '#a08a64'} strokeWidth="3" />
                  <text y="10" textAnchor="middle" fontSize="29">{hidden ? '❔' : l.icon}</text>
                  {!hidden && <text className="lm-name" y="52" textAnchor="middle">{l.name}</text>}
                  {reached && i > 0 && <g transform="translate(18 -36)"><rect x="0" y="0" width="2.5" height="20" fill="#6b4423" /><path d="M2.5 0 h13 l-4 5 l4 5 h-13 Z" fill="#e5484d" /></g>}
                </g>
              )
            })}
            {!knownAll && LANDMARKS.slice(nextIdx + 1).map((l) => (
              <g key={l.id} className="fog" filter="url(#fog)" aria-hidden="true"><ellipse cx={l.x} cy={l.y} rx="78" ry="54" fill="#fbf6ea" /><ellipse cx={l.x + 34} cy={l.y - 18} rx="52" ry="40" fill="#ffffff" /><ellipse cx={l.x - 36} cy={l.y + 14} rx="48" ry="34" fill="#f4eedf" /></g>
            ))}
            {TRAINERS.filter((t) => trainerState(t, total, beatenT) !== 'ahead' && t.at < ROAD_LENGTH).map((t) => {
              const p = journeyAt(t.at), st = trainerState(t, total, beatenT)
              return (
                <g key={t.id} className={`map-trainer ${st}`} transform={`translate(${p.x} ${p.y})`} data-testid={`map-trainer-${t.id}`} data-state={st}>
                  <title>{st === 'beaten' ? `${t.name} (beaten)` : `${t.name} is waiting for a battle!`}</title>
                  <circle r="11" fill={st === 'beaten' ? '#9bd68a' : '#e5484d'} stroke="#fff" strokeWidth="3" />
                  <text y="5" textAnchor="middle" fontSize="14" fontWeight="800" fill="#fff">{st === 'beaten' ? '✓' : '!'}</text>
                </g>
              )
            })}
            <HeroOnMap x={s.x} y={s.y} walking={walking} />
          </svg>
          {walking && travelled > 0 && <div className="journey-banner" role="status">🥾 Walking the {hm(travelled)} you focused since your last visit…</div>}
          {!walking && chapters.length > 0 && (
            <div className="chapter-pop" role="dialog" aria-label="New chapter" data-testid="chapter-pop">
              <div className="chapter-kicker">📜 New chapter{chapters.length > 1 ? `s (${chapters.length})` : ''} unlocked</div>
              <div className="chapter-title">{chapters[chapters.length - 1].icon} {chapters[chapters.length - 1].name}</div>
              <p>{chapters[chapters.length - 1].lore}</p>
              <div className="chapter-reward" data-testid="chapter-reward">
                <div className="chapter-kicker">🎁 Your reward{chapters.length > 1 ? ` (and ${chapters.length - 1} more chapter${chapters.length > 2 ? 's' : ''} of loot)` : ''}</div>
                <Rewards l={chapters[chapters.length - 1]} relic={final.lap === 1} />
                <div className="hint">Gold and XP are added now. Eggs, potions and treats are in your stable on the Hero tab.</div>
              </div>
              <button className="primary" onClick={() => setChapters([])}>Onward!</button>
            </div>
          )}
          {picked && chapters.length === 0 && (
            <div className="chapter-pop" role="dialog" aria-label={picked.name} data-testid="lore-card">
              <div className="chapter-kicker">Chapter {LANDMARKS.indexOf(picked) + 1}</div>
              <div className="chapter-title">{picked.icon} {picked.name}</div>
              <p>{picked.lore}</p>
              <button onClick={() => setPicked(null)}>Close</button>
            </div>
          )}
        </div>
        {final.next ? (
          <div className="journey-next" data-testid="journey-next">
            <div><span aria-hidden="true">{final.next.icon}</span> Next stop: <b>{final.next.name}</b> · <b>{hm(final.toNext)}</b> of focus away</div>
            <div className="journey-bounty" data-testid="journey-bounty"><span className="hint">Waiting for you there:</span> <Rewards l={final.next} relic={final.lap === 1} /></div>
            <div className="meter"><div style={{ width: `${final.legPct}%` }} /></div>
            {today > 0 && <div className="hint">Today you walked {hm(today)} of the road ✨ (the bright dashes)</div>}
          </div>
        ) : null}
      </div>

      <Wilds />
      <RelicShelf minutes={total} />
      </div>

      <div className="panel journey-chapters">
        <h3>Your story</h3>
        <ol className="chapter-list">
          {LANDMARKS.map((l, i) => {
            const reached = knownAll || i < nextIdx, isNext = !knownAll && i === nextIdx
            return (
              <li key={l.id} className={reached ? 'reached' : isNext ? 'next' : 'locked'} data-testid={`chapter-${l.id}`}>
                <span className="ch-icon" aria-hidden="true">{reached || isNext ? l.icon : '🔒'}</span>
                <div>
                  <div className="ch-name">Chapter {i + 1}: {reached || isNext ? l.name : '???'}{reached && l.gold > 0 && <span className="ch-gold">✓ claimed</span>}</div>
                  {l.gold > 0 && <Rewards l={l} relic={final.lap === 1 || !reached} />}
                  <div className="hint">{reached ? l.lore : isNext ? `${hm(final.toNext)} of focus until you find out what happens here.` : `Hidden in the fog · ${hm(l.m)} from home`}</div>
                </div>
              </li>
            )
          })}
        </ol>
      </div>

    </section>
  )
}
