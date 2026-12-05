import { useMemo, useState } from 'react'
import { armySummary, armyUnits, nextRecruit, recruitBlock } from '../game/army'
import { ARMY } from '../game/balance'
import { CATALOG } from '../game/unlocks'
import { UNITS, unitPixels } from '../game/units'
import { useGame } from '../game/useGame'
import { useStore } from '../store'

// A unit drawn as pixel art (game/units.ts).
export function UnitArt({ id, size = 48, label }: { id: string; size?: number; label?: string }) {
  const px = useMemo(() => unitPixels(id), [id])
  return (
    <svg viewBox={`0 0 ${px.w} ${px.h}`} width={size * (px.w / px.h)} height={size} role="img" shapeRendering="crispEdges" className="unit-art" aria-label={label ?? id}>
      {px.rects.map((r, i) => <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill={r.fill} />)}
    </svg>
  )
}

/** A row of small sprites for an army (counts per unit type), in a fixed type order. */
export function Warband({ counts, size = 30 }: { counts: Record<string, number>; size?: number }) {
  return (
    <div className="warband" aria-label="Your army">
      {UNITS.flatMap((u) => Array.from({ length: counts[u.id] ?? 0 }, (_, i) => <UnitArt key={`${u.id}${i}`} id={u.id} size={size} label={u.name} />))}
    </div>
  )
}

export function Army() {
  const g = useGame()
  const unlocks = useStore((s) => s.unlocks)
  const buyUnlock = useStore((s) => s.buyUnlock)
  const [msg, setMsg] = useState('')
  const units = useMemo(() => armyUnits(unlocks), [unlocks])
  const sum = armySummary(units)

  const recruit = (id: string, name: string) => setMsg(buyUnlock(id) ? `${name} joined your army.` : `Not enough gold for a ${name} yet.`)

  return (
    <div className="panel army" data-testid="army">
      <div className="forest-head">
        <h3>Your army</h3>
        <span className="hint"><b>{sum.size}</b> / {ARMY.total} units · <b>+{Math.round(sum.bonus * 100)}%</b> damage</span>
      </div>
      <div className="meter" role="progressbar" aria-label="Army size" aria-valuenow={sum.size} aria-valuemin={0} aria-valuemax={ARMY.total}><div style={{ width: `${(sum.size / ARMY.total) * 100}%` }} /></div>
      {sum.size === 0
        ? <p className="hint army-empty">No one has joined you yet. Earn gold from focus and battles, then recruit your first Squire.</p>
        : <Warband counts={sum.counts} size={72} />}
      {msg && <p className="shop-msg" role="status">{msg}</p>}
      <ul className="shop-grid army-grid">
        {UNITS.map((u) => {
          const have = sum.counts[u.id] ?? 0, next = nextRecruit(u.id, unlocks)
          const nextItem = next ?? CATALOG.find((i) => i.id === `army-${u.id}-${have + 1}`)
          const block = nextItem ? recruitBlock(nextItem, unlocks) : `You already have ${ARMY.perType}.`
          const afford = g.gold.spendable >= u.cost
          return (
            <li key={u.id} className={`shop-item ${have > 0 ? 'owned' : ''}`} data-unit={u.id}>
              <div className="shop-visual" aria-hidden="true"><UnitArt id={u.id} size={104} /></div>
              <div className="shop-name">{u.name} <small>{have}/{ARMY.perType}</small></div>
              <div className="shop-desc">{u.blurb}<br /><b>+{Math.round(u.power * 100)}% damage each</b></div>
              <div className="shop-actions">
                {next
                  ? <button className="primary" disabled={!afford} onClick={() => recruit(next.id, u.name)} aria-label={`Recruit a ${u.name} for ${u.cost} gold`} title={afford ? `Recruit a ${u.name}` : `You need ${u.cost - g.gold.spendable} more gold`}>🪙 {u.cost}</button>
                  : <button disabled title={block ?? ''}>{have >= ARMY.perType ? 'Maxed' : 'Army full'}</button>}
              </div>
              {next && !afford && <div className="hint">{u.cost - g.gold.spendable} gold to go</div>}
            </li>
          )
        })}
      </ul>
      <p className="hint">Each unit adds a flat share of damage in the daily battle. You can have {ARMY.perType} of each kind and {ARMY.total} in all. A unit fights from the day you recruit it, never before.</p>
    </div>
  )
}
