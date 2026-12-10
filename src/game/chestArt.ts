// The treasure chest as pixel art, closed and open, drawn with the same Grid as the hero.
import { Grid, toRects, type PixelRect } from './pixelHero'

const WOOD = '#9a6434', WOOD_L = '#b97d45', WOOD_D = '#6b4423', BAND = '#f4c430', BAND_D = '#c99a0a', INSIDE = '#3b2412'
export const CHEST_W = 26, CHEST_H = 22

function body(g: Grid) {
  g.rect(2, 11, 23, 20, WOOD); g.rect(2, 11, 3, 20, WOOD_L); g.rect(22, 11, 23, 20, WOOD_D)
  g.rect(2, 14, 23, 14, WOOD_D); g.rect(2, 17, 23, 17, WOOD_D) // planks
  for (const x of [5, 19]) { g.rect(x, 11, x + 1, 20, BAND); g.rect(x + 1, 11, x + 1, 20, BAND_D) }
  g.rect(2, 20, 23, 20, WOOD_D)
}

export function chestPixels(open: boolean, tint?: string): { w: number; h: number; rects: PixelRect[] } {
  const g = new Grid(CHEST_W, CHEST_H, 0)
  if (!open) {
    g.rect(4, 4, 21, 4, WOOD_L); g.rect(3, 5, 22, 10, WOOD); g.rect(3, 5, 4, 10, WOOD_L); g.rect(21, 5, 22, 10, WOOD_D); g.rect(5, 5, 12, 5, '#d39a5e') // lid
    for (const x of [5, 19]) { g.rect(x, 4, x + 1, 10, BAND); g.rect(x + 1, 4, x + 1, 10, BAND_D) }
    g.rect(2, 10, 23, 10, WOOD_D)
    body(g)
    g.rect(11, 8, 14, 13, BAND); g.rect(14, 8, 14, 13, BAND_D); g.set(12, 10, '#2a2233'); g.set(13, 10, '#2a2233'); g.set(12, 11, '#2a2233') // lock
    g.set(11, 8, '#fff3b0')
  } else {
    g.rect(3, 1, 22, 6, WOOD_D); g.rect(4, 2, 21, 5, '#5a3a1e'); for (const x of [5, 19]) g.rect(x, 1, x + 1, 6, BAND_D) // lid flipped back: we see its inside
    g.rect(3, 7, 22, 10, INSIDE)
    const gold = tint ?? BAND
    g.rect(4, 7, 21, 10, gold); g.rect(6, 6, 19, 6, gold); g.rect(9, 5, 16, 5, gold) // a heap of loot
    for (const [x, y] of [[7, 7], [12, 5], [17, 8], [10, 9], [15, 6], [19, 9]] as const) g.set(x, y, '#fff3b0')
    g.rect(2, 10, 23, 10, WOOD_D)
    body(g)
    g.rect(11, 11, 14, 13, BAND); g.rect(14, 11, 14, 13, BAND_D) // the hasp, unlocked
  }
  g.outline()
  return { w: g.w, h: g.h, rects: toRects(g) }
}
