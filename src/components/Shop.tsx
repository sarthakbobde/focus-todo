import { useState } from 'react'
import { CATALOG, COSMETIC_CATEGORIES, isOwned, type Category, type Item } from '../game/unlocks'
import { useGame } from '../game/useGame'
import { playAlarm, unlockAudio } from '../sound'
import { useStore } from '../store'
import { TREE_SETS } from '../game/trees'

// Spend XP on cosmetics. Your LEVEL comes from total XP and never drops: only the spendable balance goes down.
export function Shop() {
  const g = useGame()
  const unlocks = useStore((s) => s.unlocks)
  const buyUnlock = useStore((s) => s.buyUnlock)
  const equip = useStore((s) => s.equip)
  const [msg, setMsg] = useState('')
  const [tab, setTab] = useState<Category>('theme') // one category at a time keeps the shop short

  const buy = (item: Item) => {
    if (buyUnlock(item.id)) { equip(item.category as Category, item.key); setMsg(`Unlocked and equipped ${item.name}.`) }
    else setMsg(`Not enough XP for ${item.name} yet.`)
  }
  const preview = (key: string) => { unlockAudio(); playAlarm(key) } // audio needs a click first, which this is

  return (
    <div className="panel shop">
      <div className="forest-head">
        <h3>Rewards shop</h3>
        <span className="hint"><b>{g.spendable.toLocaleString()}</b> XP to spend</span>
      </div>
      <p className="hint">Earn XP by focusing. Spending it never lowers your level, which is based on your total XP.</p>
      {msg && <p className="shop-msg" role="status">{msg}</p>}

      <div className="seg shop-tabs" role="tablist" aria-label="Reward type">
        {COSMETIC_CATEGORIES.map((c) => {
          const items = CATALOG.filter((i) => i.category === c.id)
          return (
            <button key={c.id} role="tab" aria-selected={tab === c.id} className={tab === c.id ? 'on' : ''} onClick={() => setTab(c.id)}>
              {c.title} <small>{items.filter((i) => isOwned(i, unlocks)).length}/{items.length}</small>
            </button>
          )
        })}
      </div>

      {COSMETIC_CATEGORIES.filter((c) => c.id === tab).map((cat) => (
        <div className="shop-cat" key={cat.id}>
          <h4>{cat.title}</h4>
          <p className="hint">{cat.blurb}</p>
          <ul className="shop-grid">
            {CATALOG.filter((i) => i.category === cat.id).map((item) => {
              const owned = isOwned(item, unlocks), equipped = g.equipped[cat.id] === item.key
              const afford = g.spendable >= item.cost
              return (
                <li key={item.id} className={`shop-item ${owned ? 'owned' : ''} ${equipped ? 'equipped' : ''}`} data-item={item.id}>
                  <div className="shop-visual" aria-hidden="true">
                    {item.swatch ? <span className="swatch" style={{ background: item.swatch }} /> : cat.id === 'trees'
                      ? <span className="tree-preview">{(['sprout', 'pine', 'oak', 'palm'] as const).map((k) => TREE_SETS[item.key][k].emoji).join(' ')}</span>
                      : <span className="sound-emoji">{item.emoji}</span>}
                  </div>
                  <div className="shop-name">{item.name}</div>
                  <div className="shop-desc">{cat.id === 'trees' ? TREE_SETS[item.key].pine.label + ' · ' + TREE_SETS[item.key].oak.label + ' · ' + TREE_SETS[item.key].palm.label : item.description}</div>
                  <div className="shop-actions">
                    {owned
                      ? <button disabled={equipped} aria-pressed={equipped} onClick={() => equip(item.category as Category, item.key)}>{equipped ? 'Equipped ✓' : 'Equip'}</button>
                      : <button className="primary" disabled={!afford} onClick={() => buy(item)} aria-label={`Unlock ${item.name} for ${item.cost} XP`} title={afford ? `Unlock ${item.name} for ${item.cost} XP` : `You need ${item.cost - g.spendable} more XP`}>🔒 {item.cost} XP</button>}
                    {cat.id === 'sound' && <button className="link-btn" onClick={() => preview(item.key)} aria-label={`Preview ${item.name}`}>▶ Preview</button>}
                  </div>
                  {!owned && !afford && <div className="hint">{item.cost - g.spendable} XP to go</div>}
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </div>
  )
}
