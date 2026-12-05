// The army's unit types and their pixel art. Recruiting is a gold purchase (see game/army.ts); each unit adds a flat
// share of damage in the daily battle. Same drawing approach as the hero: small functions on a grid, auto outline.
import { Grid, toRects, type PixelRect } from './pixelHero'

export { UNITS, maxPower, unitType, type UnitType } from './unitTypes'

const SKIN = '#f5cfa6', SKIN_S = '#d9a77a', EYE = '#2a2233', GOLD = '#f4c430', WOOD = '#7a5230'

// A small face shared by the humans: skin, a shaded cheek, eyes, mouth and a little blush.
function face(g: Grid, x0 = 10, y0 = 5) {
  g.rect(x0, y0, x0 + 7, y0 + 7, SKIN); g.rect(x0 + 7, y0 + 1, x0 + 7, y0 + 7, SKIN_S)
  g.set(x0 + 2, y0 + 4, EYE); g.set(x0 + 5, y0 + 4, EYE); g.set(x0 + 2, y0 + 3, '#ffffff'); g.set(x0 + 5, y0 + 3, '#ffffff')
  g.rect(x0 + 3, y0 + 6, x0 + 4, y0 + 6, '#b5654a'); g.set(x0 + 1, y0 + 5, '#f2a28f'); g.set(x0 + 6, y0 + 5, '#e58f7c')
}
// Two legs and boots, lit from the left.
function legs(g: Grid, pants: string, pantsS: string, boots: string) {
  g.rect(10, 23, 13, 29, pants); g.rect(14, 23, 17, 29, pantsS); g.rect(9, 29, 13, 31, boots); g.rect(14, 29, 18, 31, boots); g.rect(9, 29, 10, 30, '#ffffff22')
}
const hand = (g: Grid, x: number, y: number) => g.rect(x, y, x + 1, y + 1, SKIN)

const SPRITES: Record<string, (g: Grid) => void> = {
  squire: (g) => {
    legs(g, '#3b4a6b', '#2d3a56', '#5a3b22')
    g.rect(9, 13, 18, 22, '#c9a066'); g.rect(9, 13, 10, 22, '#dcb97e'); g.rect(17, 13, 18, 22, '#a98150')
    g.rect(9, 19, 18, 20, '#5a3b22'); g.rect(13, 19, 14, 20, GOLD); g.rect(10, 12, 17, 13, '#c0392b'); g.rect(16, 14, 17, 17, '#a02c22')
    g.rect(7, 14, 8, 19, '#c9a066'); g.rect(19, 14, 20, 19, '#a98150'); hand(g, 7, 20); hand(g, 19, 20)
    face(g)
    g.rect(9, 3, 18, 6, '#6b3f2a'); g.rect(9, 3, 10, 9, '#6b3f2a'); g.rect(17, 3, 18, 8, '#55321f'); g.rect(10, 7, 13, 7, '#6b3f2a'); g.rect(11, 3, 15, 3, '#8f5a3b')
    g.rect(21, 7, 22, 19, '#dfe5ee'); g.rect(22, 7, 22, 19, '#aab4c3'); g.rect(21, 6, 21, 6, '#ffffff'); g.rect(20, 20, 23, 20, GOLD); g.rect(21, 21, 22, 23, '#6b4423')
    g.rect(2, 15, 8, 23, WOOD); g.rect(3, 16, 7, 22, '#a8733a'); g.rect(3, 16, 4, 22, '#c18a4c'); g.rect(4, 18, 6, 20, '#cfd6e0'); g.set(5, 19, '#ffffff')
  },
  archer: (g) => {
    g.rect(19, 9, 21, 19, '#6b4423'); g.rect(19, 9, 19, 19, '#8a5a2b'); g.rect(19, 7, 19, 8, '#e8e8e8'); g.rect(21, 7, 21, 8, '#e5484d'); g.rect(20, 6, 20, 8, '#e8e8e8')
    legs(g, '#5a4a2a', '#473a20', '#3e2816')
    g.rect(9, 13, 18, 22, '#4aa857'); g.rect(9, 13, 10, 22, '#6dc17a'); g.rect(17, 13, 18, 22, '#37803f')
    g.line(10, 13, 17, 21, '#6b4423'); g.line(11, 13, 18, 21, '#6b4423'); g.rect(9, 20, 18, 21, '#6b4423'); g.rect(13, 20, 14, 21, GOLD)
    g.rect(7, 14, 8, 19, '#4aa857'); g.rect(19, 14, 20, 19, '#37803f'); hand(g, 7, 20); hand(g, 19, 20)
    g.rect(8, 2, 19, 13, '#3f8f4a'); g.rect(8, 2, 19, 2, '#58b266'); g.rect(18, 3, 19, 13, '#2f6f3a'); g.rect(8, 11, 19, 13, '#3f8f4a')
    face(g, 10, 6); g.rect(9, 5, 18, 5, '#2f6f3a'); g.rect(9, 12, 18, 13, '#3f8f4a'); g.rect(9, 12, 10, 14, '#3f8f4a'); g.rect(9, 13, 18, 13, '#4aa857')
    g.rect(17, 1, 19, 2, '#e5484d'); g.rect(19, 0, 21, 1, '#ff7a7a')
    g.line(7, 5, 4, 10, WOOD); g.line(4, 10, 3, 15, WOOD); g.line(3, 15, 4, 20, WOOD); g.line(4, 20, 7, 25, WOOD); g.rect(7, 5, 7, 25, '#f1f1f1'); g.rect(4, 14, 5, 16, '#4b2d1a')
  },
  knight: (g) => {
    legs(g, '#7b8697', '#5f6a7a', '#4a5260')
    g.rect(8, 13, 19, 22, '#9aa5b1'); g.rect(8, 13, 10, 22, '#c9d1d9'); g.rect(17, 13, 19, 22, '#7b8697')
    g.rect(11, 14, 16, 23, '#2f80ed'); g.rect(11, 14, 12, 23, '#5a9bf5'); g.rect(13, 15, 14, 22, GOLD); g.rect(11, 17, 16, 18, GOLD); g.rect(8, 21, 19, 21, '#4a5260')
    g.rect(6, 12, 9, 15, '#c9d1d9'); g.rect(18, 12, 21, 15, '#9aa5b1'); g.rect(6, 16, 8, 21, '#9aa5b1'); g.rect(19, 16, 21, 21, '#7b8697'); g.rect(6, 22, 8, 23, '#6a7483'); g.rect(20, 22, 21, 23, '#6a7483')
    g.rect(9, 2, 18, 12, '#aab4c3'); g.rect(9, 2, 11, 11, '#e3e8ef'); g.rect(17, 2, 18, 12, '#7b8697'); g.rect(9, 2, 18, 2, '#ffffff66')
    g.rect(11, 7, 17, 8, '#2a2233'); g.set(12, 7, '#7be3f2'); g.set(15, 7, '#7be3f2'); g.rect(13, 10, 16, 10, '#5a6473'); g.rect(13, 12, 16, 12, '#5a6473')
    g.rect(11, 0, 16, 1, '#d33a3a'); g.rect(16, 1, 18, 3, '#d33a3a'); g.rect(11, 0, 12, 0, '#ff6b6b')
    g.rect(21, 3, 22, 20, '#e3e8ef'); g.rect(22, 3, 22, 20, '#aab4c3'); g.rect(20, 21, 24, 21, GOLD); g.rect(21, 22, 22, 24, '#6b4423')
    g.rect(0, 14, 6, 22, '#2f80ed'); g.rect(1, 23, 5, 24, '#2f80ed'); g.rect(2, 25, 4, 25, '#2f80ed'); g.rect(0, 14, 6, 14, '#6aa7f5'); g.rect(3, 15, 3, 24, GOLD); g.rect(1, 18, 5, 18, GOLD); g.rect(0, 14, 0, 22, '#1f5fc0')
  },
  mage: (g) => {
    g.rect(23, 6, 23, 31, WOOD); g.rect(22, 3, 24, 5, '#7be3f2'); g.rect(23, 2, 23, 2, '#7be3f2'); g.rect(23, 6, 23, 6, '#7be3f2'); g.rect(21, 4, 21, 4, '#7be3f2'); g.rect(25, 4, 25, 4, '#7be3f2'); g.set(23, 4, '#ffffff'); g.set(22, 3, '#d9fbff')
    g.set(20, 1, '#c8f6ff'); g.set(26, 1, '#c8f6ff'); g.set(26, 7, '#c8f6ff')
    g.rect(8, 13, 19, 29, '#6f42c1'); g.rect(7, 22, 20, 30, '#6f42c1'); g.rect(8, 13, 10, 30, '#8f63e0'); g.rect(17, 13, 19, 30, '#4b2d8a'); g.rect(18, 22, 20, 30, '#4b2d8a')
    g.rect(13, 14, 14, 29, GOLD); g.rect(8, 20, 19, 20, GOLD); g.rect(7, 29, 20, 30, GOLD); g.rect(12, 21, 15, 22, '#d4a017'); g.rect(11, 13, 16, 13, '#eee9dd')
    g.rect(5, 14, 8, 21, '#6f42c1'); g.rect(19, 14, 22, 21, '#4b2d8a'); g.rect(5, 14, 6, 21, '#8f63e0'); hand(g, 5, 22); hand(g, 21, 19)
    g.rect(10, 7, 17, 13, SKIN); g.rect(17, 8, 17, 13, SKIN_S); g.set(12, 9, EYE); g.set(15, 9, EYE)
    g.rect(10, 11, 17, 16, '#eee9dd'); g.rect(16, 12, 17, 16, '#cfc8b6'); g.rect(11, 15, 16, 17, '#eee9dd'); g.rect(12, 11, 15, 11, '#ffffff'); g.rect(13, 12, 14, 12, '#b5654a')
    g.rect(6, 5, 21, 6, '#4b2d8a'); g.rect(6, 5, 21, 5, '#6f42c1'); g.rect(9, 3, 18, 4, '#6f42c1'); g.rect(9, 4, 18, 4, GOLD); g.rect(11, 1, 16, 2, '#6f42c1'); g.rect(13, 0, 15, 0, '#8f63e0'); g.set(13, 2, '#ffffff'); g.rect(16, 0, 17, 0, '#4b2d8a')
    g.rect(9, 30, 13, 31, '#3e2816'); g.rect(14, 30, 18, 31, '#3e2816')
  },
}

/** A soft shadow on the ground, painted only where nothing else is, so the sprite does not float. */
function shadow(g: Grid) {
  for (const [y, x0, x1] of [[34, 8, 23], [35, 10, 21]] as const) for (let x = x0; x <= x1; x++) if (!g.get(x, y)) g.set(x, y, '#0000002b')
}

export function unitPixels(id: string): { w: number; h: number; rects: PixelRect[] } {
  const drawn = new Grid(32, 38, 0) // margins so the outline is never clipped
  ;(SPRITES[id] ?? SPRITES.squire)(drawn)
  const g = drawn.shifted(2, 2); g.outline(); shadow(g)
  return { w: g.w, h: g.h, rects: toRects(g) }
}
