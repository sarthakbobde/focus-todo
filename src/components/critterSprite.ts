// Critters are drawn at 2× resolution, which is up to ~1,400 rectangles each. As SVG that would be thousands of DOM
// nodes on the Critterdex, so each sprite is painted once onto a canvas and cached as a PNG data URL: one <img> per
// critter, decoded once by the browser. Where there is no canvas (tests, very old browsers) callers fall back to SVG.
import { critterPixels } from '../game/critterArt'

const cache = new Map<string, string>()
export const SILHOUETTE = '#2a2438'

export function critterSprite(fam: string, stage: number, shiny = false, silhouette = false): string {
  const key = `${fam}:${stage}:${shiny}:${silhouette}`
  const hit = cache.get(key); if (hit !== undefined) return hit
  let url = ''
  try {
    const px = critterPixels(fam, stage, shiny), cv = document.createElement('canvas')
    cv.width = px.w; cv.height = px.h
    const ctx = cv.getContext('2d')
    if (ctx) { for (const r of px.rects) { ctx.fillStyle = silhouette ? SILHOUETTE : r.fill; ctx.fillRect(r.x, r.y, r.w, r.h) } url = cv.toDataURL('image/png') }
  } catch { url = '' }
  cache.set(key, url); return url
}
