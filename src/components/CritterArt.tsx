import { useMemo } from 'react'
import { critterPixels } from '../game/critterArt'
import { SILHOUETTE, critterSprite } from './critterSprite'
import { TYPES, critterName, family } from '../game/critters'

export function CritterArt({ fam, stage, shiny = false, size = 64, silhouette = false, className = '' }: { fam: string; stage: number; shiny?: boolean; size?: number; silhouette?: boolean; className?: string }) {
  const px = useMemo(() => critterPixels(fam, stage, shiny), [fam, stage, shiny])
  const url = useMemo(() => critterSprite(fam, stage, shiny, silhouette), [fam, stage, shiny, silhouette])
  const label = silhouette ? 'Unknown critter' : critterName(fam, stage), w = size * (px.w / px.h)
  if (url) return <img src={url} width={w} height={size} className={`critter-art ${className}`} alt={label} draggable={false} />
  return (
    <svg viewBox={`0 0 ${px.w} ${px.h}`} width={w} height={size} shapeRendering="crispEdges" className={`critter-art ${className}`} role="img" aria-label={label}>
      {px.rects.map((r, i) => <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill={silhouette ? SILHOUETTE : r.fill} />)}
    </svg>
  )
}
export const TypeTag = ({ fam }: { fam: string }) => { const t = family(fam)?.type; return t ? <span className="type-tag" style={{ background: TYPES[t].color }}>{TYPES[t].icon} {TYPES[t].name}</span> : null }

