import { useMemo, useState } from 'react'
import { PETS } from '../game/balance'
import { itemPixels, petPixels } from '../game/petArt'
import { POTIONS, SPECIES, petName, potion, species } from '../game/petTypes'
import { feedBlock, hatchBlock, isMount, nextBossDay, petKey, petBonusOn } from '../game/pets'
import { useGame } from '../game/useGame'
import { useStore } from '../store'

const Rects = ({ px, size, label, className }: { px: { w: number; h: number; rects: { x: number; y: number; w: number; h: number; fill: string }[] }; size: number; label: string; className: string }) => (
  <svg viewBox={`0 0 ${px.w} ${px.h}`} width={size * (px.w / px.h)} height={size} role="img" shapeRendering="crispEdges" className={className} aria-label={label}>
    {px.rects.map((r, i) => <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill={r.fill} />)}
  </svg>
)

/** A pet or mount drawn as pixel art (game/petArt.ts). */
export function PetArt({ species: s, potion: p, mount = false, size = 64, label }: { species: string; potion: string; mount?: boolean; size?: number; label?: string }) {
  const px = useMemo(() => petPixels(s, p, mount), [s, p, mount])
  return <Rects px={px} size={size} className="pet-art" label={label ?? petName(petKey(s, p))} />
}
export function ItemArt({ kind, what, size = 36, label }: { kind: 'egg' | 'potion' | 'food'; what: string; size?: number; label: string }) {
  const px = useMemo(() => itemPixels(kind, what), [kind, what])
  return <Rects px={px} size={size} className="item-art" label={label} />
}

export function Pets() {
  const g = useGame()
  const st = g.stable
  const hatchPet = useStore((s) => s.hatchPet), feedPet = useStore((s) => s.feedPet)
  const settings = useStore((s) => s.settings), updateSettings = useStore((s) => s.updateSettings)
  const tz = settings.timeZone
  const [egg, setEgg] = useState(''), [pot, setPot] = useState(''), [msg, setMsg] = useState('')
  const owned = new Map(st.pets.map((p) => [p.key, p]))
  const mounts = st.pets.filter(isMount).length
  const bonus = petBonusOn(st.pets, g.today, tz)
  const eggsHeld = SPECIES.filter((s) => (st.eggs[s.id] ?? 0) > 0), potionsHeld = POTIONS.filter((p) => (st.potions[p.id] ?? 0) > 0)
  const block = egg && pot ? hatchBlock(st, egg, pot) : 'Pick an egg and a potion.'

  const hatch = () => {
    if (!egg || !pot) return
    if (hatchPet(egg, pot)) { setMsg(`${petName(petKey(egg, pot))} hatched!`); setEgg(''); setPot('') } else setMsg(block ?? 'Could not hatch that.')
  }
  const feed = (key: string) => setMsg(feedPet(key) ? `${petName(key)} ate a treat.` : feedBlock(st, key) ?? 'Could not feed that.')

  return (
    <div className="panel pets" data-testid="pets">
      <div className="forest-head">
        <h3>Pets and mounts</h3>
        <span className="hint"><b>{st.pets.length}</b> / {SPECIES.length * POTIONS.length} pets · <b>{mounts}</b> mounts · <b>+{Math.round(bonus.bonus * 1000) / 10}%</b> damage</span>
      </div>
      <p className="hint">Finished sessions sometimes drop an egg, a potion or a treat (longer sessions drop more). An egg plus a potion hatches a pet. Feed a pet {PETS.feedsToMount} treats and it grows into a mount.</p>

      <div className="pet-inv" aria-label="Inventory" data-testid="pet-inventory">
        {eggsHeld.map((s) => (
          <button key={s.id} className={`inv ${egg === s.id ? 'on' : ''}`} aria-pressed={egg === s.id} data-egg={s.id} onClick={() => setEgg(egg === s.id ? '' : s.id)} title={`${s.name} egg`}>
            <ItemArt kind="egg" what={s.id} label={`${s.name} egg`} /><b>×{st.eggs[s.id]}</b><span>{s.name}</span>
          </button>
        ))}
        {potionsHeld.map((p) => (
          <button key={p.id} className={`inv ${pot === p.id ? 'on' : ''}`} aria-pressed={pot === p.id} data-potion={p.id} onClick={() => setPot(pot === p.id ? '' : p.id)} title={`${p.name} hatching potion`}>
            <ItemArt kind="potion" what={p.id} label={`${p.name} potion`} /><b>×{st.potions[p.id]}</b><span>{p.name}</span>
          </button>
        ))}
        <div className="inv static" data-testid="food-count" title="Pet treats">
          <ItemArt kind="food" what="treat" label="Pet treat" /><b>×{st.food}</b><span>Treats</span>
        </div>
      </div>
      {eggsHeld.length + potionsHeld.length === 0 && <p className="hint">Nothing to hatch yet. Finish a focus session and something may drop.</p>}
      <div className="pet-hatch">
        <button className="primary" disabled={!!block} onClick={hatch} title={block ?? 'Hatch it'}>🥚 Hatch{egg && pot ? ` ${petName(petKey(egg, pot))}` : ''}</button>
        {!(egg && pot) && block && <span className="hint" data-testid="hatch-need">{eggsHeld.length > 0 && potionsHeld.length === 0 ? "You have eggs but no hatching potion yet. A potion drops from finished sessions (longer ones drop more); then pick an egg and a potion." : eggsHeld.length === 0 && potionsHeld.length > 0 ? 'You have a potion but no egg yet. Eggs drop from finished sessions.' : egg || pot ? `Now pick ${egg ? 'a potion' : 'an egg'} too.` : block}</span>}
        {egg && pot && block && <span className="hint">{block}</span>}
      </div>
      {msg && <p className="shop-msg" role="status">{msg}</p>}

      {st.pets.length > 0 && (
        <div className="pet-cards" role="list" aria-label="Your pets">
          {st.pets.map((pet) => {
            const key = pet.key, mount = isMount(pet), isPet = settings.pet === key, isRide = settings.mount === key
            return (
              <div key={key} role="listitem" className={`pet-card ${mount ? 'mount' : ''}`} data-card={key}>
                <PetArt species={pet.species} potion={pet.potion} mount={mount} size={64} />
                <div className="pet-name">{petName(key)}</div>
                {mount ? <div className="pet-state">⭐ Mount</div> : <div className="meter" role="progressbar" aria-label={`${petName(key)} feeding`} aria-valuenow={pet.feeds} aria-valuemax={PETS.feedsToMount}><div style={{ width: `${(pet.feeds / PETS.feedsToMount) * 100}%` }} /></div>}
                <div className="pet-actions">
                  {!mount && <button onClick={() => feed(key)} disabled={!st.food} title={st.food ? 'Feed a treat' : 'No treats left'}>🍎 {pet.feeds}/{PETS.feedsToMount}</button>}
                  <button className={isPet ? 'on' : ''} aria-pressed={isPet} onClick={() => updateSettings({ pet: isPet ? '' : key })}>{isPet ? 'With you' : 'Take along'}</button>
                  {mount && <button className={isRide ? 'on' : ''} aria-pressed={isRide} onClick={() => updateSettings({ mount: isRide ? '' : key })}>{isRide ? 'Riding' : 'Ride'}</button>}
                </div>
              </div>
            )
          })}
        </div>
      )}

      <h4 className="pet-sub">Collection</h4>
      <div className="coll-grid" aria-label="Collection">
        {SPECIES.map((s) => (
          <div key={s.id} className="coll-row">
            <span className="coll-name">{s.name}{s.rare && ' ✨'}</span>
            {POTIONS.map((p) => {
              const key = petKey(s.id, p.id), pet = owned.get(key)
              return <div key={key} className={`coll ${pet ? 'have' : 'empty'}`} data-slot={key} title={pet ? petName(key) : `${p.name} ${s.name}: not hatched yet`}><PetArt species={s.id} potion={p.id} mount={!!pet && isMount(pet)} size={30} label={pet ? petName(key) : `${p.name} ${s.name} (not hatched)`} /></div>
            })}
          </div>
        ))}
      </div>
      <p className="hint" data-testid="dragon-hint">🐉 {species('dragon')?.blurb} Next boss day: <b>{new Date(`${nextBossDay(g.today)}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}</b>{nextBossDay(g.today) === g.today && ' (today!)'}. {potion('golden') && 'Golden potions are the rarest.'} Every pet adds +{PETS.petBonus * 100}% damage in the daily battle and every mount +{PETS.mountBonus * 100}%, up to +{PETS.bonusCap * 100}%.</p>
    </div>
  )
}
