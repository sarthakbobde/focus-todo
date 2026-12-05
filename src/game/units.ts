// The army's unit types and their pixel art. Recruiting is a gold purchase (see game/army.ts); each unit adds a flat
// share of damage in the daily battle. Same drawing approach as the hero: small functions on a grid, auto outline.
import { Grid, toRects, type PixelRect } from './pixelHero'

export { UNITS, maxPower, unitType, type UnitType } from './unitTypes'

const SKIN = '#f5cfa6'
const SPRITES: Record<string, (g: Grid) => void> = {
  squire: (g) => {
    g.rect(5, 2, 10, 7, SKIN); g.rect(5, 1, 10, 3, '#6b3f2a'); g.rect(5, 4, 5, 5, '#6b3f2a'); g.set(6, 5, '#2a2233'); g.set(9, 5, '#2a2233'); g.rect(7, 7, 8, 7, '#9c3f3f')
    g.rect(4, 8, 11, 15, '#b9895a'); g.rect(4, 12, 11, 12, '#6b4423'); g.rect(4, 8, 5, 11, '#d3a878'); g.rect(5, 16, 6, 19, '#3b4a6b'); g.rect(9, 16, 10, 19, '#3b4a6b'); g.rect(4, 20, 6, 21, '#5a3b22'); g.rect(9, 20, 11, 21, '#5a3b22')
    g.rect(13, 5, 13, 13, '#cfd6e0'); g.rect(12, 14, 14, 14, '#d4a017'); g.rect(13, 15, 13, 16, '#6b4423')
  },
  archer: (g) => {
    g.rect(4, 1, 11, 8, '#3f8f4a'); g.rect(4, 1, 11, 2, '#2f6f3a'); g.rect(6, 4, 9, 8, SKIN); g.set(7, 6, '#2a2233'); g.set(9, 6, '#2a2233')
    g.rect(4, 9, 11, 16, '#4aa857'); g.rect(4, 13, 11, 13, '#6b4423'); g.rect(4, 9, 5, 12, '#6dc17a'); g.rect(5, 17, 6, 19, '#5a4a2a'); g.rect(9, 17, 10, 19, '#5a4a2a'); g.rect(4, 20, 6, 21, '#3e2816'); g.rect(9, 20, 11, 21, '#3e2816')
    g.line(13, 4, 14, 8, '#8a5a2b'); g.line(14, 8, 14, 12, '#8a5a2b'); g.line(14, 12, 13, 17, '#8a5a2b'); g.line(13, 4, 13, 17, '#f1f1f1')
  },
  knight: (g) => {
    g.rect(4, 1, 11, 8, '#aab4c3'); g.rect(4, 7, 11, 8, '#7b8697'); g.rect(5, 4, 10, 5, '#2a2233'); g.rect(7, 0, 8, 1, '#d33a3a'); g.rect(4, 1, 6, 2, '#eef1f6')
    g.rect(3, 9, 12, 16, '#9aa5b1'); g.rect(3, 9, 5, 12, '#c9d1d9'); g.rect(10, 12, 12, 16, '#7b8697'); g.rect(3, 14, 12, 14, '#d4a017'); g.rect(5, 17, 6, 19, '#7b8697'); g.rect(9, 17, 10, 19, '#7b8697'); g.rect(4, 20, 6, 21, '#4a5260'); g.rect(9, 20, 11, 21, '#4a5260')
    g.rect(0, 10, 3, 17, '#2f80ed'); g.rect(1, 18, 2, 19, '#2f80ed'); g.rect(1, 12, 2, 14, '#f4c430')
  },
  mage: (g) => {
    g.rect(5, 0, 10, 1, '#6f42c1'); g.rect(4, 2, 11, 3, '#6f42c1'); g.rect(3, 4, 12, 4, '#4b2d8a'); g.rect(6, 5, 9, 8, SKIN); g.set(7, 6, '#2a2233'); g.set(9, 6, '#2a2233'); g.rect(6, 8, 9, 9, '#eee9dd')
    g.rect(4, 9, 11, 19, '#6f42c1'); g.rect(3, 15, 12, 19, '#6f42c1'); g.rect(4, 9, 5, 14, '#8f63e0'); g.rect(10, 10, 11, 19, '#4b2d8a'); g.rect(7, 12, 8, 13, '#f4c430'); g.rect(4, 20, 11, 21, '#3e2816')
    g.rect(14, 5, 14, 20, '#7a5230'); g.rect(13, 2, 15, 4, '#7be3f2'); g.set(14, 3, '#ffffff'); g.set(12, 1, '#c8f6ff'); g.set(16, 4, '#c8f6ff')
  },
}

export function unitPixels(id: string): { w: number; h: number; rects: PixelRect[] } {
  const drawn = new Grid(22, 28, 2) // margins so the outline is never clipped
  ;(SPRITES[id] ?? SPRITES.squire)(drawn)
  const g = drawn.shifted(0, 2); g.outline() // two rows down: the tallest sprites start on row 0
  return { w: g.w, h: g.h, rects: toRects(g) }
}
