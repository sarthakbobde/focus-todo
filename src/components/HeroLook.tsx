import { FACE_LIST, STANCES, faceOf, stanceOf } from '../game/pixelHero'
import { useState } from 'react'
import { useStore } from '../store'

/** The hero's free cosmetic choices (face and stance), shared by the Hero tab, the arena's quick editor and Settings. */
export function HeroLook({ stance = true }: { stance?: boolean }) {
  const face = useStore((s) => s.settings.face), cur = useStore((s) => s.settings.stance), update = useStore((s) => s.updateSettings)
  return (
    <div className="hero-look">
      {stance && (
        <div className="seg stance-pick" role="group" aria-label="Stance">
          {STANCES.map((st) => <button key={st.id} className={stanceOf(cur) === st.id ? 'on' : ''} aria-pressed={stanceOf(cur) === st.id} title={st.hint} onClick={() => update({ stance: st.id })}>{st.label}</button>)}
        </div>
      )}
      <div className="seg stance-pick face-pick" role="group" aria-label="Face" data-testid="face-pick">
        {FACE_LIST.map((f) => <button key={f.id} className={faceOf(face) === f.id ? 'on' : ''} aria-pressed={faceOf(face) === f.id} onClick={() => update({ face: f.id })}>{f.label}</button>)}
      </div>
    </div>
  )
}

/** A small gear that opens the look pickers in a popover (the Hero tab). */
export function HeroLookButton({ hasCompanion = false }: { hasCompanion?: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="look-wrap">
      <button type="button" className="look-gear" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label="Customize hero look" title="Customize look" data-testid="look-toggle">⚙</button>
      {open && <div className="look-pop" role="dialog" aria-label="Hero look" data-testid="look-pop"><HeroLook />{hasCompanion && <HeroView />}</div>}
    </div>
  )
}

const VIEWS: { id: 'hero' | 'pet' | 'both'; label: string }[] = [{ id: 'hero', label: 'Hero' }, { id: 'pet', label: 'Pet' }, { id: 'both', label: 'Together' }]
/** Show just the hero, just the pet or mount, or both together. */
export function HeroView() {
  const cur = useStore((s) => s.settings.heroView) ?? 'both', update = useStore((s) => s.updateSettings)
  return (
    <div className="seg stance-pick view-pick" role="group" aria-label="Show" data-testid="view-pick">
      {VIEWS.map((v) => <button key={v.id} className={cur === v.id ? 'on' : ''} aria-pressed={cur === v.id} onClick={() => update({ heroView: v.id })}>{v.label}</button>)}
    </div>
  )
}
