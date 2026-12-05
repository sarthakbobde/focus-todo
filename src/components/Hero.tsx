import { useState } from 'react'
import { slotItem } from '../game/hero'
import { CATALOG, GEAR_CATEGORIES, balanceFor, isOwned, type Category, type Item } from '../game/unlocks'
import { useGame } from '../game/useGame'
import { useStore } from '../store'

const STAT_INFO = [
  { id: 'strength', label: 'Strength', icon: '💪', how: 'Grows with every focused hour.' },
  { id: 'focus', label: 'Focus', icon: '🎯', how: 'Grows with each session of 45 minutes or more.' },
  { id: 'resolve', label: 'Resolve', icon: '🛡️', how: 'Grows with your longest streak.' },
] as const

// The hero drawn from the equipped gear: plain SVG plus emoji, so there are no image files to load or ship.
export function HeroAvatar({ equipped }: { equipped: Record<Category, string> }) {
  const weapon = slotItem('weapon', equipped.weapon), shield = slotItem('shield', equipped.shield)
  const armor = slotItem('armor', equipped.armor), hat = slotItem('costume', equipped.costume)
  return (
    <svg viewBox="0 0 140 160" role="img" className="hero-avatar" aria-label={`Hero wearing ${[weapon, shield, armor, hat].filter(Boolean).map((i) => i!.name).join(', ')}`}>
      <ellipse cx="70" cy="152" rx="36" ry="6" className="hero-shadow" />
      <rect x="52" y="108" width="14" height="40" rx="5" fill="#3b3f4a" /><rect x="74" y="108" width="14" height="40" rx="5" fill="#3b3f4a" />
      <rect x="44" y="62" width="52" height="54" rx="14" fill={armor?.swatch ?? '#7c8aa5'} stroke="rgba(0,0,0,.25)" strokeWidth="2" />
      <rect x="36" y="68" width="14" height="40" rx="7" fill={armor?.swatch ?? '#7c8aa5'} stroke="rgba(0,0,0,.25)" strokeWidth="2" />
      <rect x="90" y="68" width="14" height="40" rx="7" fill={armor?.swatch ?? '#7c8aa5'} stroke="rgba(0,0,0,.25)" strokeWidth="2" />
      <circle cx="70" cy="42" r="20" fill="#f2c6a0" stroke="rgba(0,0,0,.2)" strokeWidth="2" />
      <circle cx="63" cy="42" r="2.4" fill="#2b2b33" /><circle cx="77" cy="42" r="2.4" fill="#2b2b33" />
      <path d="M62 50 Q70 56 78 50" stroke="#2b2b33" strokeWidth="2" fill="none" strokeLinecap="round" />
      {hat && hat.key !== 'none' && <text x="70" y="30" textAnchor="middle" fontSize="30">{hat.emoji}</text>}
      {shield && <path d="M8 74 h34 v26 q0 20 -17 28 q-17 -8 -17 -28 z" fill={shield.swatch ?? '#a97c50'} stroke="rgba(0,0,0,.35)" strokeWidth="2.5" />}
      {weapon && <text x="116" y="108" textAnchor="middle" fontSize="44">{weapon.emoji}</text>}
    </svg>
  )
}

const bonusText = (i: Item) => Object.entries(i.bonus ?? {}).filter(([, v]) => v).map(([k, v]) => `+${v} ${k[0].toUpperCase()}${k.slice(1)}`).join(', ')

export function Hero() {
  const g = useGame()
  const unlocks = useStore((s) => s.unlocks)
  const buyUnlock = useStore((s) => s.buyUnlock)
  const equip = useStore((s) => s.equip)
  const [tab, setTab] = useState<Category>('weapon')
  const [msg, setMsg] = useState('')
  const balances = { xp: g.spendable, gold: g.gold.spendable }

  const buy = (item: Item) => {
    if (buyUnlock(item.id)) { equip(item.category, item.key); setMsg(`Bought and equipped ${item.name}.`) }
    else setMsg(`Not enough gold for ${item.name} yet.`)
  }

  return (
    <div className="panel hero" data-testid="hero">
      <div className="forest-head">
        <h3>Your hero</h3>
        <span className="hint gold-balance" title="Gold comes from focused minutes, finished tasks and goal days"><b>🪙 {g.gold.spendable.toLocaleString()}</b> gold</span>
      </div>
      <div className="hero-top">
        <HeroAvatar equipped={g.equipped} />
        <ul className="hero-stats" aria-label="Hero stats">
          {STAT_INFO.map((s) => {
            const total = g.hero.total[s.id], bonus = g.hero.bonus[s.id]
            return (
              <li key={s.id} title={s.how} data-stat={s.id}>
                <span className="stat-name"><span aria-hidden="true">{s.icon}</span> {s.label}</span>
                <b>{total}</b>{bonus > 0 && <small className="stat-bonus">+{bonus} gear</small>}
              </li>
            )
          })}
        </ul>
      </div>
      <p className="hint">Stats grow from the work you have already done. Gear adds on top and is bought with gold.</p>
      {msg && <p className="shop-msg" role="status">{msg}</p>}

      <div className="seg shop-tabs" role="tablist" aria-label="Gear slot">
        {GEAR_CATEGORIES.map((c) => {
          const items = CATALOG.filter((i) => i.category === c.id)
          return (
            <button key={c.id} role="tab" aria-selected={tab === c.id} className={tab === c.id ? 'on' : ''} onClick={() => setTab(c.id)}>
              {c.title} <small>{items.filter((i) => isOwned(i, unlocks)).length}/{items.length}</small>
            </button>
          )
        })}
      </div>
      <ul className="shop-grid">
        {CATALOG.filter((i) => i.category === tab).map((item) => {
          const owned = isOwned(item, unlocks), equipped = g.equipped[item.category] === item.key
          const afford = balanceFor(item, balances) >= item.cost
          return (
            <li key={item.id} className={`shop-item ${owned ? 'owned' : ''} ${equipped ? 'equipped' : ''}`} data-item={item.id}>
              <div className="shop-visual" aria-hidden="true">
                {item.category === 'shield' || item.category === 'armor' ? <span className="swatch sq" style={{ background: item.swatch }} /> : <span>{item.emoji}</span>}
              </div>
              <div className="shop-name">{item.name}</div>
              <div className="shop-desc">{item.description}{bonusText(item) && <><br /><b>{bonusText(item)}</b></>}</div>
              <div className="shop-actions">
                {owned
                  ? <button disabled={equipped} aria-pressed={equipped} onClick={() => equip(item.category, item.key)}>{equipped ? 'Equipped ✓' : 'Equip'}</button>
                  : <button className="primary" disabled={!afford} onClick={() => buy(item)} aria-label={`Buy ${item.name} for ${item.cost} gold`} title={afford ? `Buy ${item.name}` : `You need ${item.cost - g.gold.spendable} more gold`}>🪙 {item.cost}</button>}
              </div>
              {!owned && !afford && <div className="hint">{item.cost - g.gold.spendable} gold to go</div>}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
