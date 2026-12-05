import { useEffect, useMemo, useRef, useState } from 'react'
import {
  autoBucket, byHour, daysBetween, delta, distribution, efficiency, firstDay, heatmap, kpi, period, timeline, trend,
  type Bucket, type Data, type DayRange, type Kpi, type Period,
} from '../../reports/compute'
import { useStore } from '../../store'
import { addDays, dayKey } from '../../time'
import { buildSheets } from '../../export/build'
import { downloadCsv, downloadXlsx } from '../../export/download'
import { streakStats } from '../../game/streak'
import { Icon } from '../icons'
import { EmptyStats } from './EmptyStats'
import { BarChart, Donut, Heatmap, PALETTE, TimelineChart } from './charts'

type Preset = '7d' | '30d' | '90d' | '365d' | 'all' | 'custom'
const PRESETS: Preset[] = ['7d', '30d', '90d', '365d', 'all', 'custom']
const PRESET_LABEL: Record<Preset, string> = { '7d': '7 days', '30d': '30 days', '90d': '90 days', '365d': '1 year', all: 'All time', custom: 'Custom' }
const fmtMin = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h ${Math.round(m % 60)}m` : `${Math.round(m)}m`)

function Delta({ cur, prev }: { cur: number; prev: number }) {
  const d = delta(cur, prev)
  if (d === null) return <small className="delta">–</small>
  return <small className={`delta ${d >= 0 ? 'up' : 'down'}`}>{d >= 0 ? '▲' : '▼'} {Math.abs(Math.round(d))}%</small>
}

export function Reports() {
  const sessions = useStore((s) => s.sessions)
  const tasks = useStore((s) => s.tasks)
  const projects = useStore((s) => s.projects)
  const goal = useStore((s) => s.goals.find((g) => g.id === 'daily' && !g.deleted))
  const tz = useStore((s) => s.settings.timeZone)

  const [preset, setPreset] = useState<Preset>('30d')
  const [custom, setCustom] = useState<DayRange>({ from: '', to: '' })
  const [projectId, setProjectId] = useState('all')
  const [dist, setDist] = useState<'project' | 'task'>('project')
  const [effAll, setEffAll] = useState(false)
  const today = dayKey(Date.now(), tz)
  const [tlDay, setTlDay] = useState(today)

  const [exporting, setExporting] = useState(false)
  const [exportErr, setExportErr] = useState('')
  const runExport = async (kind: 'xlsx' | 'csv') => {
    setExporting(true); setExportErr('')
    try {
      const sheets = buildSheets({ data, tz, range, projectId, goal, today })
      if (kind === 'csv') downloadCsv(sheets, range)
      else await downloadXlsx(sheets, range)
    } catch (e) { setExportErr(`Export failed: ${(e as Error).message}`) }
    finally { setExporting(false) }
  }

  const heatRef = useRef<HTMLDivElement>(null)
  useEffect(() => { const el = heatRef.current; if (el) el.scrollLeft = el.scrollWidth }, []) // open on the most recent weeks

  const data: Data = useMemo(() => ({ sessions, tasks, projects }), [sessions, tasks, projects])

  const range: DayRange = useMemo(() => {
    if (preset === 'all') return { from: firstDay(data, tz, today), to: today }
    if (preset === 'custom') return custom.from && custom.to && custom.from <= custom.to ? custom : { from: addDays(today, -29), to: today }
    const n = { '7d': 7, '30d': 30, '90d': 90, '365d': 365 }[preset]
    return { from: addDays(today, -(n - 1)), to: today }
  }, [preset, custom, data, tz, today])

  const r = useMemo(() => {
    const cards = (['today', 'week', 'month'] as Period[]).map((p) => {
      const { current, previous } = period(p, today)
      return { p, cur: kpi(data, tz, current, projectId), prev: kpi(data, tz, previous, projectId) }
    })
    const all = kpi(data, tz, { from: '0000-01-01', to: today }, projectId)
    const bucket: Bucket = autoBucket(range)
    return {
      cards, all, bucket,
      inRange: kpi(data, tz, range, projectId),
      trend: trend(data, tz, range, bucket, projectId),
      dist: distribution(data, tz, range, dist, projectId),
      timeline: timeline(data, tz, tlDay, projectId),
      heat: heatmap(data, tz, today, projectId),
      hours: byHour(data, tz, range, projectId),
      streak: streakStats(data, tz, today, goal, projectId),
      eff: efficiency(data, projectId),
    }
  }, [data, tz, projectId, range, dist, tlDay, today, goal])

  const days = daysBetween(range.from, range.to)
  const bestHour = r.hours.reduce((bi, v, i, a) => (v > a[bi] ? i : bi), 0)
  const todayCard = r.cards[0].cur
  const goalPct = goal && goal.target > 0 ? Math.min(100, ((goal.metric === 'minutes' ? todayCard.focusMin : todayCard.pomodoros) / goal.target) * 100) : null

  // Nothing recorded yet at all (checked across ALL projects, so filtering to an empty project never hides the toolbar).
  if (!sessions.some((x) => !x.deleted)) return <EmptyStats />

  return (
    <div className="reports">
      <div className="report-toolbar">
        <div className="rt-filters">
          <select value={projectId} onChange={(e) => setProjectId(e.target.value)} aria-label="Project filter">
            <option value="all">All projects</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <div className="seg" role="tablist" aria-label="Date range">
            {PRESETS.map((p) => (
              <button key={p} role="tab" aria-selected={preset === p} className={preset === p ? 'on' : ''} onClick={() => setPreset(p)}>{PRESET_LABEL[p]}</button>
            ))}
          </div>
        </div>
        <div className="rt-actions">
          <button disabled={exporting} onClick={() => runExport('xlsx')}><Icon name="download" size={16} /> {exporting ? 'Exporting…' : 'Export Excel'}</button>
          <button disabled={exporting} onClick={() => runExport('csv')} title="Download the raw sessions as CSV">CSV</button>
        </div>
      </div>
      {exportErr && <p className="err" role="alert">{exportErr}</p>}
      {preset === 'custom' && (
        <div className="row">
          <input type="date" value={custom.from} onChange={(e) => setCustom({ ...custom, from: e.target.value })} aria-label="From" />
          <input type="date" value={custom.to} onChange={(e) => setCustom({ ...custom, to: e.target.value })} aria-label="To" />
        </div>
      )}

      <div className="rgrid">
      <section className="rsec span-all">
      <h3>Overview</h3>
      <div className="kpis">
        {r.cards.map(({ p, cur, prev }) => (
          <div className="card" key={p}>
            <h4>{p === 'today' ? 'Today' : p === 'week' ? 'This week' : 'This month'}</h4>
            <div className="big">{cur.pomodoros} <span>🍅</span></div>
            <Delta cur={cur.pomodoros} prev={prev.pomodoros} />
            <div>{fmtMin(cur.focusMin)} focus <Delta cur={cur.focusMin} prev={prev.focusMin} /></div>
            <div>{cur.tasksCompleted} tasks done</div>
          </div>
        ))}
        <div className="card">
          <h4>All time</h4>
          <div className="big">{r.all.pomodoros} <span>🍅</span></div>
          <div>{fmtMin(r.all.focusMin)} focus</div>
          <div>{r.all.tasksCompleted} tasks done</div>
        </div>
      </div>

      <h3>Selected range <small>({range.from} → {range.to})</small></h3>
      <p className="summary">
        <b>{r.inRange.pomodoros}</b> 🍅 · <b>{fmtMin(r.inRange.focusMin)}</b> focus · <b>{r.inRange.tasksCompleted}</b> tasks ·{' '}
        <b>{fmtMin(r.inRange.focusMin / days)}</b>/day avg · <b>{r.inRange.interrupted}</b> interrupted
      </p>

      </section>
      <section className="rsec span-all">
      <h3>Trend <small>(per {r.bucket})</small></h3>
      {r.trend.every((t) => t.min === 0) ? (
        <div className="chart-empty">
          <p>No focus time in this range.</p>
          {preset !== 'all' && <button onClick={() => setPreset('all')}>Show all time</button>}
        </div>
      ) : (
        <BarChart label={`Focus minutes per ${r.bucket}`} points={r.trend.map((t) => ({ label: r.bucket === 'month' ? t.key : t.key.slice(5), value: t.min }))} />
      )}

      </section>
      <section className="rsec">
      <h3>Distribution</h3>
      <div className="seg"><button className={dist === 'project' ? 'on' : ''} onClick={() => setDist('project')}>by project</button><button className={dist === 'task' ? 'on' : ''} onClick={() => setDist('task')}>by task</button></div>
      <div className="dist">
        <Donut center={fmtMin(r.dist.reduce((a, x) => a + x.min, 0))} label={`Focus time by ${dist}`} slices={r.dist.map((s) => ({ label: s.label, value: s.min }))} />
        <ul>
          {r.dist.slice(0, 8).map((s, i) => (
            <li key={s.id}><span className="dot" style={{ background: PALETTE[i % PALETTE.length] }} />{s.label}<b>{fmtMin(s.min)}</b></li>
          ))}
          {r.dist.length === 0 && <li className="empty">No focus time in this range.</li>}
        </ul>
      </div>

      </section>
      <section className="rsec">
      <h3>Timeline</h3>
      <div className="row"><input type="date" value={tlDay} max={today} onChange={(e) => setTlDay(e.target.value || today)} aria-label="Timeline day" /></div>
      {r.timeline.length === 0 ? <div className="chart-empty compact"><p>No sessions on this day.</p></div> : <TimelineChart blocks={r.timeline} />}
      <p className="legend"><i className="block-done-sw" /> completed <i className="block-abandoned-sw" /> interrupted</p>

      </section>
      <section className="rsec span-all">
      <h3>Last 12 months</h3>
      <div className="heat-wrap" ref={heatRef}><Heatmap cells={r.heat.cells} max={r.heat.max} /></div>
      {r.heat.max === 0 && <p className="hint">Days you focus will light up here.</p>}

      </section>
      <section className="rsec">
      <h3>Best time of day</h3>
      {r.hours[bestHour] > 0 ? (
        <>
          <BarChart label="Focus minutes by hour of day" points={r.hours.map((v, i) => ({ label: String(i), value: v }))} />
          <p className="summary">You focus most around <b>{String(bestHour).padStart(2, '0')}:00</b>.</p>
        </>
      ) : <div className="chart-empty compact"><p>No focus time in this range yet.</p></div>}

      </section>
      <section className="rsec">
      <h3>Goal & streak</h3>
      <div className="kpis">
        <div className="card">
          <h4>Daily goal</h4>
          {goalPct === null ? <p className="empty">Set a goal in Settings.</p> : (
            <><div className="big">{Math.round(goalPct)}%</div><div className="meter" role="progressbar" aria-valuenow={Math.round(goalPct)} aria-valuemin={0} aria-valuemax={100}><div style={{ width: `${goalPct}%` }} /></div></>
          )}
        </div>
        <div className="card"><h4>Current streak</h4><div className="big">{r.streak.current} <span>days</span></div><small>{r.streak.freezeAvailable ? '❄️ freeze ready' : '❄️ freeze used this week'}</small></div>
        <div className="card"><h4>Longest streak</h4><div className="big">{r.streak.longest} <span>days</span></div></div>
      </div>

      </section>
      <section className="rsec span-all">
      <h3>Task efficiency</h3>
      {r.eff.ratio !== null && <p className="summary">Actual vs estimated: <b>{Math.round(r.eff.ratio * 100)}%</b> {r.eff.ratio > 1 ? '(tasks take longer than planned)' : '(on or under plan)'}</p>}
      <table className="eff"><thead><tr><th>Task</th><th>Est.</th><th>Actual</th></tr></thead>
        <tbody>{r.eff.rows.slice(0, effAll ? 50 : 6).map((e) => <tr key={e.id}><td>{e.title}</td><td>{e.estimate}</td><td className={e.actual > e.estimate ? 'over' : ''}>{e.actual}</td></tr>)}</tbody>
      </table>
      {r.eff.rows.length > 6 && <button className="link-btn" onClick={() => setEffAll(!effAll)}>{effAll ? 'Show fewer' : `Show all ${Math.min(50, r.eff.rows.length)} tasks`}</button>}
      {r.eff.rows.length === 0 && <p className="empty">Complete tasks with estimates to see this.</p>}
      </section>
      </div>
    </div>
  )
}

export type { Kpi }
