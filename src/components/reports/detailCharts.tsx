import type { CalendarCell, Series, StackedPoint, TimelineRow } from '../../reports/detailed'

// Extra chart components for the detailed stats. Same approach as charts.tsx: small, dependency-free SVG/HTML, every mark
// has a tooltip, and each chart carries an aria-label so the numbers are reachable without colour or hover.
const fmt = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h ${Math.round(m % 60)}m` : `${Math.round(m)}m`)
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

// ---------------------------------------------------------------------------------------------------------------------
export function StackedBars({ points, series, label, labelFor, colorOf }: { points: StackedPoint[]; series: Series[]; label: string; labelFor: (key: string) => string; colorOf: (id: string) => string }) {
  const W = 600, H = 190, pad = 22
  const max = Math.max(1, ...points.map((p) => p.total))
  const bw = (W - 8) / Math.max(1, points.length), every = Math.ceil(points.length / 12)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="chart">
      {points.map((p, i) => {
        let y = H - pad
        return (
          <g key={p.key}>
            {series.map((s) => {
              const v = p.parts[s.id] ?? 0
              if (v <= 0) return null
              const h = Math.max(1.5, (v / max) * (H - pad - 6)); y -= h
              return <rect key={s.id} x={4 + i * bw + bw * 0.12} y={y} width={Math.max(1, bw * 0.76)} height={h} fill={colorOf(s.id)}><title>{`${labelFor(p.key)} · ${s.name}: ${fmt(v)}`}</title></rect>
            })}
            {i % every === 0 && <text x={4 + i * bw + bw / 2} y={H - 6} textAnchor="middle" className="axis">{labelFor(p.key)}</text>}
          </g>
        )
      })}
    </svg>
  )
}

// ---------------------------------------------------------------------------------------------------------------------
export function LineArea({ points, label }: { points: { label: string; value: number }[]; label: string }) {
  const W = 600, H = 170, pad = 22
  const max = Math.max(1, ...points.map((p) => p.value)), n = Math.max(1, points.length - 1)
  const x = (i: number) => 6 + (i / n) * (W - 12), y = (v: number) => H - pad - (v / max) * (H - pad - 14)
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ')
  const every = Math.ceil(points.length / 8), last = points[points.length - 1]
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="chart">
      {points.length > 0 && <path d={`${line} L${x(points.length - 1)},${H - pad} L${x(0)},${H - pad} Z`} className="area-fill" />}
      <path d={line} className="line-stroke" />
      {points.map((p, i) => <circle key={i} cx={x(i)} cy={y(p.value)} r={points.length > 60 ? 0 : 2.5} className="line-dot"><title>{`${p.label}: ${fmt(p.value)} in total`}</title></circle>)}
      {points.map((p, i) => i % every === 0 && <text key={`l${i}`} x={x(i)} y={H - 6} textAnchor="middle" className="axis">{p.label}</text>)}
      {last && <text x={W - 6} y={12} textAnchor="end" className="axis strong">{fmt(last.value)}</text>}
    </svg>
  )
}

// ---------------------------------------------------------------------------------------------------------------------
export interface HBarRow { id: string; label: string; value: number; display: string; sub?: string; color: string }
export function HBars({ rows, label }: { rows: HBarRow[]; label: string }) {
  const max = Math.max(1e-9, ...rows.map((r) => r.value))
  return (
    <ul className="hbars" aria-label={label}>
      {rows.map((r) => (
        <li key={r.id}>
          <div className="hbar-top"><span className="dot" style={{ background: r.color }} /><span className="hbar-label">{r.label}</span><b>{r.display}</b></div>
          <div className="hbar-track"><div className="hbar-fill" style={{ width: `${Math.max(2, (r.value / max) * 100)}%`, background: r.color }} /></div>
          {r.sub && <div className="hint">{r.sub}</div>}
        </li>
      ))}
    </ul>
  )
}

// ---------------------------------------------------------------------------------------------------------------------
export function PunchCard({ grid, max }: { grid: number[][]; max: number }) {
  const cell = 20, left = 34, top = 6
  const level = (m: number) => (m <= 0 || max <= 0 ? 0 : Math.min(4, Math.ceil((m / max) * 4)))
  const W = left + 24 * cell, H = top + 7 * cell + 18
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Focus minutes by weekday and hour of day" className="punch">
      {DAYS.map((d, r) => <text key={d} x={left - 6} y={top + r * cell + 14} textAnchor="end" className="axis">{d}</text>)}
      {[0, 3, 6, 9, 12, 15, 18, 21].map((h) => <text key={h} x={left + h * cell + cell / 2} y={H - 4} textAnchor="middle" className="axis">{h}</text>)}
      {grid.map((row, r) => row.map((m, h) => (
        <rect key={`${r}-${h}`} x={left + h * cell + 1} y={top + r * cell + 1} width={cell - 2} height={cell - 2} rx={3} className={`heat l${level(m)}`}>
          <title>{`${DAYS[r]} ${String(h).padStart(2, '0')}:00 · ${fmt(m)}`}</title>
        </rect>
      )))}
    </svg>
  )
}

// ---------------------------------------------------------------------------------------------------------------------
// One row per day on a 24 hour axis. Each block is a session: coloured by project, amber when it was given up.
export function WeekTimeline({ rows, colorOf }: { rows: TimelineRow[]; colorOf: (projectId: string) => string }) {
  const W = 760, left = 66, right = 52, rowH = 30, top = 18, axisW = W - left - right
  const H = top + rows.length * rowH + 6
  const x = (m: number) => left + (m / 1440) * axisW
  const short = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', timeZone: 'UTC' })
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Focus sessions over the last days, one row per day" className="chart timeline-week">
      {[0, 6, 12, 18, 24].map((h) => (
        <g key={h}>
          <line x1={x(h * 60)} x2={x(h * 60)} y1={top - 4} y2={H - 4} className="gridline" />
          <text x={x(h * 60)} y={11} textAnchor={h === 0 ? 'start' : h === 24 ? 'end' : 'middle'} className="axis">{String(h).padStart(2, '0')}:00</text>
        </g>
      ))}
      {rows.map((r, i) => {
        const y = top + i * rowH
        return (
          <g key={r.day}>
            <text x={left - 8} y={y + rowH / 2 + 4} textAnchor="end" className="axis strong">{short(r.day)}</text>
            <rect x={left} y={y + 4} width={axisW} height={rowH - 8} rx={5} className="row-track" />
            {r.blocks.map((b) => (
              <rect key={b.id} x={x(b.startMin)} y={y + 6} width={Math.max(3, (b.durMin / 1440) * axisW)} height={rowH - 12} rx={3}
                fill={b.status === 'completed' ? colorOf(b.projectId) : '#f5a524'} opacity={b.status === 'completed' ? 1 : 0.9}>
                <title>{`${b.label} · ${String(Math.floor(b.startMin / 60)).padStart(2, '0')}:${String(Math.round(b.startMin % 60)).padStart(2, '0')} · ${Math.round(b.durMin)} min${b.status === 'abandoned' ? ' (interrupted)' : ''}`}</title>
              </rect>
            ))}
            <text x={W - right + 8} y={y + rowH / 2 + 4} className="axis">{r.minutes ? fmt(r.minutes) : '–'}</text>
          </g>
        )
      })}
    </svg>
  )
}

// ---------------------------------------------------------------------------------------------------------------------
export function MonthCalendar({ weeks, max, onPrev, onNext, title, canNext }: { weeks: CalendarCell[][]; max: number; onPrev: () => void; onNext: () => void; title: string; canNext: boolean }) {
  const level = (m: number) => (m <= 0 || max <= 0 ? 0 : Math.min(4, Math.ceil((m / max) * 4)))
  return (
    <div className="calendar">
      <div className="cal-head">
        <button onClick={onPrev} aria-label="Previous month">‹</button>
        <b>{title}</b>
        <button onClick={onNext} disabled={!canNext} aria-label="Next month">›</button>
      </div>
      <div className="cal-grid" role="grid" aria-label={title}>
        {DAYS.map((d) => <div key={d} className="cal-dow" role="columnheader">{d}</div>)}
        {weeks.flat().map((c) => (
          <div key={c.day} role="gridcell" className={`cal-cell ${c.inMonth ? '' : 'out'} ${c.isToday ? 'today' : ''} ${c.future ? 'future' : ''} cl${level(c.minutes)}`}
            title={c.inMonth ? `${c.day}: ${c.sessions ? `${fmt(c.minutes)} in ${c.sessions} session${c.sessions === 1 ? '' : 's'}` : 'no focus'}` : undefined}>
            <span className="cal-num">{Number(c.day.slice(8))}</span>
            {c.inMonth && c.minutes > 0 && <span className="cal-min">{fmt(c.minutes)}</span>}
          </div>
        ))}
      </div>
    </div>
  )
}
