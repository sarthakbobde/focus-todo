import { useEffect, useMemo, useState } from 'react'
import { CHEST, type Rarity } from '../game/chest'
import { chestPixels } from '../game/chestArt'
import { useGame } from '../game/useGame'
import { playSfx } from '../sound'

// Per device: whether you have watched today's chest open. The gold is yours either way (it is derived).
const OPENED_KEY = 'focus-todo-chest-opened'
export const chestOpenedOn = () => { try { return localStorage.getItem(OPENED_KEY) ?? '' } catch { return '' } }
const markOpened = (day: string) => { try { localStorage.setItem(OPENED_KEY, day) } catch { /* private mode: it just asks again */ } window.dispatchEvent(new Event('chest-opened')) }

const RARITY: Record<Rarity, { label: string; color: string }> = {
  common: { label: 'Common', color: '#f4c430' },
  rare: { label: 'Rare', color: '#4cc9f0' },
  epic: { label: 'Epic', color: '#b46cff' },
  legendary: { label: 'Legendary', color: '#ff8a3d' },
}

function ChestArt({ open, tint }: { open: boolean; tint?: string }) {
  const px = useMemo(() => chestPixels(open, tint), [open, tint])
  return (
    <svg viewBox={`0 0 ${px.w} ${px.h}`} shapeRendering="crispEdges" className="chest-art" aria-hidden="true">
      {px.rects.map((r, i) => <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill={r.fill} />)}
    </svg>
  )
}

/** Coins flying out in a fan: positions are fixed per index so the burst looks the same every time (and tests stay stable). */
const COINS = Array.from({ length: 18 }, (_, i) => {
  const a = (-160 + (i * 140) / 17) * (Math.PI / 180), d = 70 + ((i * 37) % 50)
  return { dx: Math.round(Math.cos(a) * d), dy: Math.round(Math.sin(a) * d), delay: (i % 6) * 40, spin: (i % 2 ? 1 : -1) * (180 + i * 20) }
})

export function TreasureChest() {
  const { chest } = useGame(), c = chest.today
  const [phase, setPhase] = useState<'closed' | 'shaking' | 'open'>(() => (chestOpenedOn() === c.day ? 'open' : 'closed'))
  useEffect(() => { setPhase(chestOpenedOn() === c.day ? 'open' : 'closed') }, [c.day]) // a new day brings a new chest
  const r = RARITY[c.loot.rarity]
  const surprise = c.earned && phase !== 'open' // don't give away today's loot in the tally before it is opened
  const shown = surprise ? { count: chest.count - 1, gold: chest.gold - c.loot.gold } : chest

  const open = () => {
    if (!c.earned || phase !== 'closed') return
    setPhase('shaking'); playSfx('magic')
    window.setTimeout(() => { setPhase('open'); markOpened(c.day); playSfx(c.loot.rarity === 'common' ? 'hit' : 'victory') }, 900)
  }

  return (
    <div className={`panel chest-panel phase-${phase} ${c.earned ? 'earned' : 'locked'} rarity-${c.loot.rarity}`} style={{ ['--rarity' as string]: r.color }} data-testid="chest" data-phase={phase}>
      <div className="forest-head"><h3>Daily treasure</h3><span className="hint">{shown.count > 0 ? `${shown.count} chest${shown.count === 1 ? '' : 's'} found · ${shown.gold.toLocaleString()} gold` : 'A new chest every day'}</span></div>
      <div className="chest-stage">
        {phase === 'open' && c.loot.rarity !== 'common' && <span className="chest-beams" aria-hidden="true" />}
        <button className="chest-button" onClick={open} disabled={!c.earned || phase !== 'closed'} aria-label={c.earned ? (phase === 'open' ? 'Opened treasure chest' : "Open today's treasure chest") : 'Locked treasure chest'} data-testid="chest-open">
          <ChestArt open={phase === 'open'} tint={phase === 'open' ? r.color : undefined} />
          {!c.earned && <span className="chest-lock" aria-hidden="true">🔒</span>}
        </button>
        {phase === 'open' && <span className="chest-coins" aria-hidden="true">{COINS.map((k, i) => <i key={i} style={{ ['--dx' as string]: `${k.dx}px`, ['--dy' as string]: `${k.dy}px`, ['--spin' as string]: `${k.spin}deg`, animationDelay: `${k.delay}ms` }} />)}</span>}
      </div>
      <div className="chest-text" role="status">
        {!c.earned && <><b>Locked.</b> Finish {c.left} more focus session{c.left === 1 ? '' : 's'} today to unlock it. <span className="chest-dots">{Array.from({ length: CHEST.sessions }, (_, i) => <span key={i} className={i < c.sessions ? 'on' : ''} />)}</span></>}
        {c.earned && phase === 'closed' && <><b>It's glowing!</b> Tap the chest to open it.</>}
        {phase === 'shaking' && <b>Something's moving inside…</b>}
        {phase === 'open' && <><span className="chest-rarity" data-testid="chest-rarity">{r.label}</span> <b data-testid="chest-gold">+{c.loot.gold} gold</b><br /><span className="hint">{c.loot.line} Come back tomorrow for another.</span></>}
      </div>
    </div>
  )
}
