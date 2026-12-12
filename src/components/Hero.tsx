import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { heroPixels, itemIcon, stanceOf } from '../game/pixelHero'
import { TYPES, critterName, family } from '../game/critters'
import { useLead } from '../game/useLead'
import { CritterArt } from './CritterArt'
import { slotItem } from '../game/hero'
import { CATALOG, GEAR_CATEGORIES, balanceFor, inSeason, isOwned, type Category, type Item } from '../game/unlocks'
import { SEASON_NAMES } from '../time'
import { petName } from '../game/petTypes'
import { useGame } from '../game/useGame'
import { useStore } from '../store'
import { HeroLookButton } from './HeroLook'
import { PetArt } from './Pets'

const STAT_INFO = [
  { id: 'strength', label: 'Strength', icon: '💪', how: 'Grows with every focused hour.' },
  { id: 'focus', label: 'Focus', icon: '🎯', how: 'Grows with each session of 45 minutes or more.' },
  { id: 'resolve', label: 'Resolve', icon: '🛡️', how: 'Grows with your longest streak.' },
] as const

// The hero drawn from the equipped gear as pixel art (see game/pixelHero.ts): no image files, crisp at any size.
export function HeroAvatar({ equipped, stance, face }: { equipped: Record<Category, string>; stance: string; face?: string }) {
  const weapon = slotItem('weapon', equipped.weapon), shield = slotItem('shield', equipped.shield)
  const armor = slotItem('armor', equipped.armor), hat = slotItem('costume', equipped.costume)
  const px = useMemo(() => heroPixels(equipped, stance, face), [equipped.weapon, equipped.shield, equipped.armor, equipped.costume, stance, face]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <svg viewBox={`0 0 ${px.w} ${px.h}`} role="img" shapeRendering="crispEdges" className="hero-avatar" data-stance={stanceOf(stance)} aria-label={`Hero in ${stanceOf(stance)} stance wearing ${[weapon, shield, armor, hat].filter(Boolean).map((i) => i!.name).join(', ')}`}>
      {px.rects.map((r, i) => <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill={r.fill} />)}
    </svg>
  )
}

// A gear piece drawn as the same pixel art the hero wears, so the shop shows exactly what you will see on your hero.
function ItemIcon({ item }: { item: Item }) {
  const px = useMemo(() => itemIcon(item.category as Category, item.key, item.swatch), [item.category, item.key, item.swatch])
  return (
    <svg viewBox={`0 0 ${px.w} ${px.h}`} shapeRendering="crispEdges" className="item-icon" style={{ aspectRatio: `${px.w} / ${px.h}` }}>
      {px.rects.map((r, i) => <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill={r.fill} />)}
    </svg>
  )
}

const HERO_LINES = [
  'Ready when you are! ⚔️', 'One more session? I believe in you.', 'Hey! That tickles. 😄', 'Every tree in our forest was one session.',
  'The slime fears your focus.', 'Small steps beat no steps.', 'Let\'s make today legendary.', 'Phones down, swords up!',
  'You showed up. That\'s the hard part.', 'Twenty-five minutes. We can do this.', 'I\'ve been practising my sword moves!', 'Psst… there might be treasure today. 🎁',
]

const bonusText = (i: Item) => Object.entries(i.bonus ?? {}).filter(([, v]) => v).map(([k, v]) => `+${v} ${k[0].toUpperCase()}${k.slice(1)}`).join(', ')

const PARTNER_LINES = ['*happy wiggle*', '*nuzzles your hand*', '*spins in a circle*', '*does a little hop*', '*purrs like a tiny engine*', '*proudly shows off*']
/** Your lead critter, as a pet: tap it for hearts. It grows one level at a time with your focus minutes. */
function PartnerCard() {
  const lead = useLead(), [pats, setPats] = useState(0)
  if (!lead) return null
  const name = critterName(lead.family, lead.stage), t = TYPES[family(lead.family)!.type]
  return (
    <button type="button" className={`partner-card ${pats ? 'patted' : ''}`} key={pats} data-testid="partner" onClick={() => setPats((n) => n + 1)} title={`Pet ${name}`} style={{ ['--tc' as string]: t.color }}>
      <span className="partner-art"><CritterArt fam={lead.family} stage={lead.stage} shiny={lead.shiny} size={84} />{pats > 0 && <span className="partner-hearts" aria-hidden="true">💗</span>}</span>
      <span className="partner-text">
        <b>{lead.shiny && '✨'}{name}</b> <small>Lv{lead.level} · {t.icon} {t.name}</small>
        <small>{pats ? PARTNER_LINES[pats % PARTNER_LINES.length] : `Your partner. Next level in ${lead.nextLevelIn} focus min.`}</small>
      </span>
    </button>
  )
}

export function Hero() {
  const g = useGame()
  const hasCompanion = !!(g.companions.mount || g.companions.pet)
  const picked = useStore((s) => s.settings.heroView) ?? 'both'
  const view = picked !== 'both' && !hasCompanion ? 'hero' : picked // with no pet or mount there is nothing else to show
  const unlocks = useStore((s) => s.unlocks)
  const buyUnlock = useStore((s) => s.buyUnlock), refundGold = useStore((s) => s.refundGold)
  const equip = useStore((s) => s.equip)
  const stance = useStore((s) => s.settings.stance), face = useStore((s) => s.settings.face)
  const [tab, setTab] = useState<Category>('weapon')
  const [msg, setMsg] = useState('')
  // Poke your hero: a hop and a line of encouragement. Poke a lot, quickly, and they spin.
  const [poke, setPoke] = useState<{ n: number; line: string; spin: boolean } | null>(null)
  const pokes = useRef<number[]>([])
  const onPoke = (e: MouseEvent) => {
    if (!(e.target as Element).closest('.hero-avatar')) return
    const now = Date.now(); pokes.current = [...pokes.current.filter((t) => now - t < 2500), now]
    const spin = pokes.current.length >= 6
    if (spin) pokes.current = []
    setPoke((p) => ({ n: (p?.n ?? 0) + 1, spin, line: spin ? 'Whoa, I\'m dizzy! 😵‍💫' : HERO_LINES[((p?.n ?? -1) + 1) % HERO_LINES.length] }))
  }
  useEffect(() => { if (!poke) return; const t = window.setTimeout(() => setPoke(null), 2600); return () => window.clearTimeout(t) }, [poke])
  const balances = { xp: g.spendable, gold: g.gold.spendable }

  const buy = (item: Item) => {
    if (buyUnlock(item.id)) { equip(item.category as Category, item.key); setMsg(`Bought and equipped ${item.name}.`) }
    else setMsg(`Not enough gold for ${item.name} yet.`)
  }

  return (
    <div className="panel hero" data-testid="hero">
      <div className="forest-head">
        <h3>Your hero</h3>
        <span className="hint gold-balance" title="Gold comes from focused minutes, finished tasks and goal days"><b>🪙 {g.gold.spendable.toLocaleString()}</b> gold <small data-testid="gold-ledger">(earned {g.gold.earned.toLocaleString()} · spent {g.gold.spent.toLocaleString()})</small></span>
      </div>
      {g.gold.spent > g.gold.earned && (
        <div className="refund-note" role="status" data-testid="refund-note">
          <span>You have spent more gold ({g.gold.spent.toLocaleString()}) than you have earned ({g.gold.earned.toLocaleString()}), usually because gold from removed sample data paid for gear or army units. That is why new gold seems stuck at 0.</span>
          <button onClick={() => { if (window.confirm('Give back every gear and army purchase and get its gold back? Equipped gear goes back to the starter set.')) refundGold() }}>Refund my purchases</button>
        </div>
      )}
      <div className="hero-top">
        <div className="hero-stage">
          <div className={`hero-figure view-${view} ${poke ? (poke.spin ? 'poked spin' : 'poked') : ''}`} data-view={view} onClick={onPoke} key={poke?.n ?? 0}>
            {poke && <span className="hero-bubble" role="status" data-testid="hero-bubble">{poke.line}</span>}
            {view !== 'pet' && <HeroAvatar equipped={g.equipped} stance={stance} face={face} />}
            <HeroLookButton hasCompanion={hasCompanion} />
            {view !== 'hero' && hasCompanion && (
              <div className="hero-companions" data-testid="companions" data-has={g.companions.mount && g.companions.pet ? 'both' : g.companions.mount ? 'mount' : 'pet'}>
                {g.companions.mount && <span className="companion-mount"><PetArt species={g.companions.mount.species} potion={g.companions.mount.potion} mount size={view === 'pet' ? 240 : 150} label={`Riding ${petName(g.companions.mount.key)}`} /></span>}
                {g.companions.pet && <span className="companion-pet"><PetArt species={g.companions.pet.species} potion={g.companions.pet.potion} size={view === 'pet' ? 220 : 120} label={`${petName(g.companions.pet.key)} beside you`} /></span>}
              </div>
            )}
          </div>
        </div>
        <div className="hero-side">
        <ul className="hero-stats" aria-label="Hero stats">
          {STAT_INFO.map((s) => {
            const total = g.hero.total[s.id], gear = g.hero.gear[s.id], relic = g.hero.relics[s.id]
            return (
              <li key={s.id} title={s.how} data-stat={s.id}>
                <span className="stat-name"><span aria-hidden="true">{s.icon}</span> {s.label}</span>
                <b>{total}</b>{(gear > 0 || relic > 0) && <small className="stat-bonus">{[gear > 0 && `+${gear} gear`, relic > 0 && `+${relic} relics`].filter(Boolean).join(' · ')}</small>}
              </li>
            )
          })}
        </ul>
        <PartnerCard />
        </div>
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
          const owned = isOwned(item, unlocks), equipped = g.equipped[item.category as Category] === item.key
          const afford = balanceFor(item, balances) >= item.cost, open = inSeason(item, g.today)
          return (
            <li key={item.id} className={`shop-item ${owned ? 'owned' : ''} ${equipped ? 'equipped' : ''}`} data-item={item.id}>
              <div className="shop-visual" aria-hidden="true">
                <ItemIcon item={item} />
              </div>
              <div className="shop-name">{item.name}</div>
              <div className="shop-desc">{item.description}{bonusText(item) && <><br /><b>{bonusText(item)}</b></>}</div>
              <div className="shop-actions">
                {owned
                  ? <button disabled={equipped} aria-pressed={equipped} onClick={() => equip(item.category as Category, item.key)}>{equipped ? 'Equipped ✓' : 'Equip'}</button>
                  : <button className="primary" disabled={!afford || !open} onClick={() => buy(item)} aria-label={`Buy ${item.name} for ${item.cost} gold`} title={!open ? `Only on sale in ${SEASON_NAMES[item.season!]}` : afford ? `Buy ${item.name}` : `You need ${item.cost - g.gold.spendable} more gold`}>🪙 {item.cost}</button>}
              </div>
              {!owned && !open && <div className="hint" data-testid="out-of-season">Back in {SEASON_NAMES[item.season!]}</div>}
              {!owned && open && !afford && <div className="hint">{item.cost - g.gold.spendable} gold to go</div>}
              {item.season && open && <div className="hint">Limited: {SEASON_NAMES[item.season]} only</div>}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
