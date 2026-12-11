import { useMemo } from 'react'
import { critterPixels } from '../game/critterArt'
import { TYPES, critterName, family } from '../game/critters'

export function CritterArt({ fam, stage, shiny = false, size = 64, silhouette = false, className = '' }: { fam: string; stage: number; shiny?: boolean; size?: number; silhouette?: boolean; className?: string }) {
  const px = useMemo(() => critterPixels(fam, stage, shiny), [fam, stage, shiny])
  return (
    <svg viewBox={`0 0 ${px.w} ${px.h}`} width={size * (px.w / px.h)} height={size} shapeRendering="crispEdges" className={`critter-art ${className}`} role="img" aria-label={silhouette ? 'Unknown critter' : critterName(fam, stage)}>
      {px.rects.map((r, i) => <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill={silhouette ? '#2a2438' : r.fill} />)}
    </svg>
  )
}
export const TypeTag = ({ fam }: { fam: string }) => { const t = family(fam)?.type; return t ? <span className="type-tag" style={{ background: TYPES[t].color }}>{TYPES[t].icon} {TYPES[t].name}</span> : null }

