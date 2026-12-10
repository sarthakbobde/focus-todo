import type { SeasonId } from '../time'

// Gentle seasonal weather drifting over a scene: snow in winter, blossom in spring, fireflies in summer, leaves in autumn.
// Positions come from the index (no randomness), so it looks the same every time and never jumps on re-render.
const FLAKES = Array.from({ length: 22 }, (_, i) => ({
  left: (i * 47) % 100, delay: -((i * 1.37) % 9), dur: 7 + ((i * 7) % 6), size: 3 + ((i * 5) % 4), drift: ((i % 5) - 2) * 14,
}))

export function Weather({ season }: { season: SeasonId }) {
  return (
    <span className={`weather wx-${season}`} aria-hidden="true" data-testid="weather" data-season={season}>
      {FLAKES.map((f, i) => (
        <i key={i} style={{ left: `${f.left}%`, animationDelay: `${f.delay}s`, animationDuration: `${f.dur}s`, ['--s' as string]: `${f.size}px`, ['--drift' as string]: `${f.drift}px` }} />
      ))}
    </span>
  )
}
