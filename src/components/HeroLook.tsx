import { FACE_LIST, STANCES, faceOf, stanceOf } from '../game/pixelHero'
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
