import { Weather } from './Weather'
import { useEffect, useMemo, useRef, useState } from 'react'
import { MINION_SLOTS, RANGED, SCALE, SPRITE_W, formation, partnerSlot, sfxFor, supporterFor, type Fighter } from '../game/arena'
import type { Battle } from '../game/battle'
import { onHit, type Channel } from '../game/hitFx'
import { enemyPixels, hordeForDay } from '../game/enemies'
import { heroPixels } from '../game/pixelHero'
import { useLead } from '../game/useLead'
import { CritterArt } from './CritterArt'
import { useGame } from '../game/useGame'
import { useStore } from '../store'
import { playSfx, sfxEnabled, setSfxEnabled } from '../sound'
import { seasonOf } from '../time'
import { UnitArt } from './Army'
import { EnemyArt } from './Battle'
import { PetArt } from './Pets'

// The fight as a little scene: your hero and army on the left, the day's enemy on the right. Every blow you land
// (a finished session or task) makes the hero lunge, a supporter from the army joins in (melee units charge, archers and
// mages shoot), the enemy flinches, and a sound plays. It only DRAWS the derived battle; nothing here is stored.
function MinionArt({ id, season, name }: { id: string; season: ReturnType<typeof seasonOf>['id']; name: string }) {
  const px = useMemo(() => enemyPixels(id, season), [id, season])
  return <svg viewBox={`0 0 ${px.w} ${px.h}`} role="img" shapeRendering="crispEdges" aria-label={`${name} (escort)`}>{px.rects.map((r, i) => <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill={r.fill} />)}</svg>
}

const SHOWDOWN_SLOTS = MINION_SLOTS.length

export function Arena({ b, channel, dealt }: { b: Battle; channel: Channel; dealt: number }) {
  const { equipped, companions } = useGame(), face = useStore((s) => s.settings.face)
  const lead = useLead()
  const fighters = useMemo(() => formation(b.power.army.counts, companions), [b.power.army.counts, companions.pet?.key, companions.mount?.key]) // eslint-disable-line react-hooks/exhaustive-deps
  // Survivors of earlier fights stand beside the leader (wounded, with an HP bar); the rest of the escort fills the other places.
  const escort = useMemo(() => {
    const base = hordeForDay(b.day), n = Math.min(b.showdown ? SHOWDOWN_SLOTS : 4, Math.max(base.length, b.helpers.length)) // a Sunday showdown has room for more
    return Array.from({ length: n }, (_, i) => i < b.helpers.length
      ? { enemy: b.helpers[i].enemy, hurt: b.helpers[i].hpLeft / b.helpers[i].hpMax, from: b.helpers[i].day }
      : { enemy: base[(i - b.helpers.length) % base.length], hurt: null as number | null, from: null as string | null })
  }, [b.day, b.helpers])
  const season0 = seasonOf(b.day).id
  const [strike, setStrike] = useState<{ id: number; sup: Fighter | null; minion: number } | null>(null)
  const [muted, setMuted] = useState(() => !sfxEnabled())
  const blow = useRef(0)
  const won = dealt >= b.hp
  const season = seasonOf(b.day).id

  // Subscribe once per channel; the latest army and HP are read through refs, so a re-render (which a hit itself causes,
  // because the day's numbers change) never drops the timer that ends the strike pose.
  const latest = useRef({ fighters, hp: b.hp, horde: escort.length }); latest.current = { fighters, hp: b.hp, horde: escort.length }
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => {
    const off = onHit((h) => {
      const sup = supporterFor(latest.current.fighters, blow.current++)
      setStrike({ id: h.id, sup, minion: blow.current % Math.max(1, latest.current.horde) })
      sfxFor(h.damage, latest.current.hp, h.defeated, sup).forEach((k) => { if (k === 'victory') setTimeout(() => playSfx(k), 450); else playSfx(k) })
      clearTimeout(timer.current); timer.current = setTimeout(() => setStrike(null), 900)
    }, channel)
    return () => { off(); clearTimeout(timer.current) }
  }, [channel])

  const hero = useMemo(() => heroPixels(equipped, strike ? 'attack' : 'ready', face), [equipped, strike, face])
  const partner = partnerSlot()
  const toggle = () => { const on = muted; setSfxEnabled(on); setMuted(!on); if (on) playSfx('hit') }

  return (
    <div className={`arena ${b.boss ? 'boss' : ''} ${b.showdown && b.helpers.length ? 'showdown' : ''} ${won ? 'won' : ''}`} data-season={season} data-testid="arena" role="group" aria-label={`Battle against ${b.enemy.name}`}>
      <div className="arena-sky" aria-hidden="true"><span className="sun" /><span className="cloud c1" /><span className="cloud c2" />{b.boss && <span className="embers" />}</div>
      <Weather season={season} />
      <div className="arena-ground" aria-hidden="true" />
      {fighters.map((f, i) => {
        const on = strike?.sup?.key === f.key
        return (
          <div key={f.key} className={`arena-unit ${f.pet ? (f.pet.mount ? 'is-mount' : 'is-pet') : ''} ${on ? (RANGED.has(f.type) ? 'shoot' : 'charge') : ''} ${won ? 'cheer' : ''}`}
            style={{ left: `${f.x}%`, bottom: `${f.bottom}%`, zIndex: f.z, width: `${f.w}cqw`, '--i': i, '--go': `${48 - f.x}cqw` } as React.CSSProperties}>
            {f.pet ? <PetArt species={f.pet.species} potion={f.pet.potion} mount={f.pet.mount} size={f.pet.mount ? 90 : 70} /> : <UnitArt id={f.type} size={34} label={f.type} />}
          </div>
        )
      })}
      <div key={`h${strike?.id ?? 0}`} className={`arena-hero ${strike ? 'lunge' : ''} ${won ? 'cheer' : ''}`} data-testid="arena-hero" style={{ width: `${SPRITE_W.hero * SCALE.hero}cqw` }}>
        <svg viewBox={`0 0 ${hero.w} ${hero.h}`} role="img" shapeRendering="crispEdges" aria-label="Your hero">
          {hero.rects.map((r, i) => <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill={r.fill} />)}
        </svg>
      </div>
      {lead && (
        <div key={`c${strike?.id ?? 0}`} className={`arena-partner ${strike ? 'lunge' : ''} ${won ? 'cheer' : ''}`} data-testid="arena-partner" style={{ left: `${partner.x}%`, bottom: `${partner.bottom}%`, zIndex: partner.z, width: `${partner.w}cqw` }}>
          <CritterArt fam={lead.family} stage={lead.stage} shiny={lead.shiny} size={60} />
        </div>
      )}
      {strike?.sup && RANGED.has(strike.sup.type) && (
        <span key={`p${strike.id}`} className={`arena-proj ${strike.sup.type}`} aria-hidden="true"
          style={{ left: `${strike.sup.x + 5}%`, bottom: `${strike.sup.bottom + 8}%`, '--dist': `${58 - strike.sup.x}cqw` } as React.CSSProperties} />
      )}
      {escort.map((m, i) => (
        <div key={`m${i}`} className={`arena-minion m${i} ${m.hurt !== null ? 'wounded' : ''} ${won ? 'ko' : ''} ${strike ? (strike.minion === i ? 'counter' : 'flinch') : ''}`} style={{ '--i': i, left: `${MINION_SLOTS[i].x}%`, bottom: `${MINION_SLOTS[i].bottom}%`, zIndex: MINION_SLOTS[i].z, width: `${MINION_SLOTS[i].w}cqw` } as React.CSSProperties} data-testid={m.hurt !== null ? 'survivor' : 'minion'}>
          <MinionArt id={m.enemy.id} season={season0} name={m.enemy.name} />
          {m.hurt !== null && <span className="minion-hp" aria-label={`${m.enemy.name}: ${Math.round(m.hurt * 100)}% HP left`}><i style={{ width: `${Math.max(6, m.hurt * 100)}%` }} /></span>}
        </div>
      ))}
      {b.helpers.length > escort.length && <span className="arena-more" data-testid="arena-more" title="More wounded enemies stand behind the boss">+{b.helpers.length - escort.length}</span>}
      {b.showdown && b.helpers.length > 0 && <span className="arena-showdown" aria-hidden="true">⚔️ Showdown</span>}
      <div className="arena-enemy" style={{ width: `${SPRITE_W.enemy * (b.boss ? SCALE.boss : SCALE.leader)}cqw` }}><EnemyArt id={b.enemy.id} size={80} label={b.enemy.name} live={channel === 'replay' ? 'replay' : true} defeated={won} day={b.day} /></div>
      {won && <div className="arena-victory" role="status" key="v">{b.boss ? '👑 Boss defeated!' : '⚔️ Victory!'}</div>}
      <button type="button" className="sfx-toggle" onClick={toggle} aria-pressed={!muted} aria-label={muted ? 'Turn fight sounds on' : 'Turn fight sounds off'} title={muted ? 'Fight sounds are off' : 'Fight sounds are on'}>{muted ? '🔇' : '🔊'}</button>
    </div>
  )
}
