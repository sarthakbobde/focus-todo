import { fmtMinutes, type Recap } from '../game/records'
import type { TreeKind } from '../game/forest'

// Draws the shareable weekly card onto a canvas. What you see in the preview is exactly the PNG you download.
export const CARD_W = 1200, CARD_H = 630

export interface CardOpts {
  accent: string // e.g. '#e5484d' (read from the live theme)
  levelLabel: string // 'Lv 7 · Grower'
  emoji: (kind: TreeKind) => string
}

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'
const EMOJI_FONT = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif'

// Darken a '#rrggbb' colour; anything we cannot parse falls back to the default red.
function shade(color: string, amount: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(color.trim())
  const n = parseInt(m ? m[1] : 'e5484d', 16)
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * (1 - amount))))
  return `rgb(${f((n >> 16) & 255)}, ${f((n >> 8) & 255)}, ${f(n & 255)})`
}

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2)
  c.beginPath(); c.moveTo(x + rr, y); c.arcTo(x + w, y, x + w, y + h, rr); c.arcTo(x + w, y + h, x, y + h, rr); c.arcTo(x, y + h, x, y, rr); c.arcTo(x, y, x + w, y, rr); c.closePath()
}

function wrap(c: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, lineHeight: number, maxLines: number) {
  const words = text.split(' '); let line = '', row = 0
  for (const w of words) {
    const test = line ? `${line} ${w}` : w
    if (c.measureText(test).width > maxWidth && line) { c.fillText(line, x, y + row * lineHeight); line = w; if (++row >= maxLines) return }
    else line = test
  }
  if (line) c.fillText(line, x, y + row * lineHeight)
}

const fmtDay = (k: string) => new Date(`${k}T12:00:00Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' })
export const rangeLabel = (r: Recap) => `${fmtDay(r.from)} – ${fmtDay(r.to)}`

export function drawRecapCard(canvas: HTMLCanvasElement, r: Recap, o: CardOpts) {
  canvas.width = CARD_W; canvas.height = CARD_H
  const c = canvas.getContext('2d')
  if (!c) return
  const bg = c.createLinearGradient(0, 0, CARD_W, CARD_H)
  bg.addColorStop(0, o.accent); bg.addColorStop(1, shade(o.accent, 0.5))
  c.fillStyle = bg; c.fillRect(0, 0, CARD_W, CARD_H)
  c.fillStyle = 'rgba(255,255,255,0.07)'; c.beginPath(); c.arc(1080, 60, 260, 0, Math.PI * 2); c.fill()

  c.fillStyle = '#fff'; c.textBaseline = 'alphabetic'
  c.font = `700 40px ${FONT}`; c.fillText('Focus Todo · my focus week', 56, 84)
  c.globalAlpha = 0.85; c.font = `500 28px ${FONT}`; c.fillText(rangeLabel(r), 56, 126); c.globalAlpha = 1

  // hero number + headline
  c.font = `800 128px ${FONT}`; c.fillText(r.sessions ? fmtMinutes(r.minutes) : '–', 52, 280)
  c.globalAlpha = 0.92; c.font = `500 28px ${FONT}`; wrap(c, r.headline, 56, 332, 560, 38, 3); c.globalAlpha = 1

  // stat row
  const stats: [string, string][] = [[String(r.sessions), 'sessions'], [String(r.tasksDone), 'tasks done'], [`+${r.xp}`, 'XP'], [String(r.streak), 'day streak']]
  stats.forEach(([v, l], i) => {
    const x = 56 + i * 150
    c.font = `800 46px ${FONT}`; c.fillText(v, x, 462)
    c.globalAlpha = 0.8; c.font = `500 21px ${FONT}`; c.fillText(l, x, 492); c.globalAlpha = 1
  })

  // seven bars, Monday to Sunday
  const chart = { x: 700, y: 150, w: 444, h: 250 }
  const max = Math.max(1, ...r.days.map((d) => d.minutes)), bw = chart.w / 7
  r.days.forEach((d, i) => {
    const bx = chart.x + i * bw + bw * 0.14, w = bw * 0.72, h = d.minutes > 0 ? Math.max(10, (d.minutes / max) * chart.h) : 6
    c.fillStyle = d.future ? 'rgba(255,255,255,0.18)' : r.bestDay?.day === d.day ? '#ffffff' : 'rgba(255,255,255,0.6)'
    roundRect(c, bx, chart.y + chart.h - h, w, h, 8); c.fill()
    c.fillStyle = '#fff'; c.globalAlpha = 0.85; c.font = `600 22px ${FONT}`; c.textAlign = 'center'
    c.fillText('MTWTFSS'[i], bx + w / 2, chart.y + chart.h + 34); c.globalAlpha = 1; c.textAlign = 'left'
  })
  if (r.bestDay) { c.globalAlpha = 0.85; c.font = `500 22px ${FONT}`; c.textAlign = 'right'; c.fillText(`Best day ${fmtDay(r.bestDay.day)} · ${fmtMinutes(r.bestDay.minutes)}`, chart.x + chart.w, chart.y - 18); c.textAlign = 'left'; c.globalAlpha = 1 }

  // forest + level
  const shown = r.trees.kinds.slice(-16)
  c.font = `38px ${EMOJI_FONT}`
  shown.forEach((k, i) => c.fillText(o.emoji(k), 56 + i * 44, 572))
  if (r.trees.kinds.length > shown.length) { c.font = `600 24px ${FONT}`; c.fillText(`+${r.trees.kinds.length - shown.length}`, 56 + shown.length * 44 + 4, 570) }
  c.font = `700 26px ${FONT}`
  const label = o.levelLabel, tw = c.measureText(label).width + 40
  c.fillStyle = 'rgba(255,255,255,0.2)'; roundRect(c, CARD_W - 56 - tw, 536, tw, 48, 24); c.fill()
  c.fillStyle = '#fff'; c.fillText(label, CARD_W - 56 - tw + 20, 569)
}
