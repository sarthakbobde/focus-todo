import type { Block, HeatCell } from '../../reports/compute'

// Small dependency-free SVG charts. Each carries role="img" + aria-label, and every mark has a <title>
// tooltip, so the numbers are reachable without relying on colour or hover.

export const PALETTE = ['#e5484d', '#3e63dd', '#30a46c', '#f5a524', '#8e4ec6', '#12a594', '#d6409f', '#6e6e73']

export function BarChart({ points, label, unit = 'min' }: { points: { label: string; value: number }[]; label: string; unit?: string }) {
  const W = 600, H = 160, pad = 22
  const max = Math.max(1, ...points.map((p) => p.value))
  const bw = (W - 8) / Math.max(1, points.length)
  const every = Math.ceil(points.length / 12) // thin out x labels
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="chart">
      {points.map((p, i) => {
        const h = (p.value / max) * (H - pad - 6)
        return (
          <g key={i}>
            <rect x={4 + i * bw + bw * 0.12} y={H - pad - h} width={Math.max(1, bw * 0.76)} height={Math.max(h, p.value > 0 ? 2 : 0)} rx={2} className="bar-rect">
              <title>{`${p.label}: ${Math.round(p.value)} ${unit}`}</title>
            </rect>
            {i % every === 0 && <text x={4 + i * bw + bw / 2} y={H - 6} textAnchor="middle" className="axis">{p.label}</text>}
          </g>
        )
      })}
    </svg>
  )
}

export function Donut({ slices, label, center, colors }: { slices: { label: string; value: number }[]; label: string; center?: string; colors?: string[] }) {
  const total = slices.reduce((a, s) => a + s.value, 0)
  const R = 54, C = 2 * Math.PI * R
  let offset = 0
  return (
    <svg viewBox="0 0 140 140" role="img" aria-label={label} className="donut">
      {total === 0 && <circle cx="70" cy="70" r={R} fill="none" strokeWidth="22" className="donut-empty" />}
      {slices.map((s, i) => {
        const len = (s.value / total) * C
        const el = (
          <circle key={s.label + i} cx="70" cy="70" r={R} fill="none" strokeWidth="22" stroke={colors?.[i] ?? PALETTE[i % PALETTE.length]}
            strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-offset} transform="rotate(-90 70 70)">
            <title>{`${s.label}: ${Math.round(s.value)} min (${Math.round((s.value / total) * 100)}%)`}</title>
          </circle>
        )
        offset += len
        return el
      })}
      <text x="70" y="75" textAnchor="middle" className="donut-total">{center ?? `${Math.round(total)}m`}</text>
    </svg>
  )
}

export function Heatmap({ cells, max }: { cells: HeatCell[]; max: number }) {
  const size = 11, gap = 2
  const weeks = Math.ceil(cells.length / 7)
  const level = (m: number) => (m <= 0 || max <= 0 ? 0 : Math.min(4, Math.ceil((m / max) * 4)))
  return (
    <svg viewBox={`0 0 ${weeks * (size + gap)} ${7 * (size + gap)}`} role="img" aria-label="Focus time per day" className="heatmap" style={{ width: `min(100%, ${weeks * (weeks <= 14 ? 28 : 22)}px)`, minWidth: weeks <= 14 ? undefined : 520 }}>
      {cells.map((c, i) => (
        <rect key={c.key} x={Math.floor(i / 7) * (size + gap)} y={(i % 7) * (size + gap)} width={size} height={size} rx={2} className={`heat l${level(c.min)}`}>
          <title>{`${c.key}: ${Math.round(c.min)} min`}</title>
        </rect>
      ))}
    </svg>
  )
}

export function TimelineChart({ blocks }: { blocks: Block[] }) {
  const W = 600, H = 60
  const x = (m: number) => (m / 1440) * W
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Focus sessions across the day" className="chart">
      {[0, 6, 12, 18, 24].map((h) => (
        <g key={h}>
          <line x1={x(h * 60)} x2={x(h * 60)} y1={8} y2={36} className="gridline" />
          <text x={x(h * 60)} y={52} textAnchor={h === 0 ? 'start' : h === 24 ? 'end' : 'middle'} className="axis">{String(h).padStart(2, '0')}:00</text>
        </g>
      ))}
      {blocks.map((b) => (
        <rect key={b.id} x={x(b.startMin)} y={12} width={Math.max(2, x(b.durMin))} height={20} rx={3}
          className={b.status === 'completed' ? 'block-done' : 'block-abandoned'}>
          <title>{`${b.label} · ${Math.floor(b.startMin / 60)}:${String(b.startMin % 60).padStart(2, '0')} · ${Math.round(b.durMin)} min${b.status === 'abandoned' ? ' (interrupted)' : ''}`}</title>
        </rect>
      ))}
    </svg>
  )
}
