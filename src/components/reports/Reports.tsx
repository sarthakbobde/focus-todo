import { useEffect, useMemo, useRef, useState } from 'react'
import {
  autoBucket, byHour, daysBetween, delta, distribution, efficiency, firstDay, heatmap, kpi, period,
  type Bucket, type Data, type DayRange, type Kpi, type Period,
} from '../../reports/compute'
import {
  cumulative, insights, lengthHistogram, monthCalendar, pctChange, previousRange, projectTimes, punchCard, rangeDetail, topTasks,
  trendByProject, weekTimeline, weekdayStats,
} from '../../reports/detailed'
import { useStore } from '../../store'
import { addDays, dayKey } from '../../time'
import { buildSheets } from '../../export/build'
import { downloadCsv, downloadXlsx } from '../../export/download'
import { streakStats } from '../../game/streak'
import { Icon } from '../icons'
import { EmptyStats } from './EmptyStats'
import { SessionLog } from './SessionLog'
import { BarChart, Donut, Heatmap, PALETTE } from './charts'
import { HBars, LineArea, MonthCalendar, PunchCard, StackedBars, WeekTimeline } from './detailCharts'

type Preset = '7d' | '30d' | '90d' | '365d' | 'all' | 'custom'
const PRESETS: Preset[] = ['7d', '30d', '90d', '365d', 'all', 'custom']
const PRESET_LABEL: Record<Preset, string> = { '7d': '7 days', '30d': '30 days', '90d': '90 days', '365d': '1 year', all: 'All time', custom: 'Custom' }
const fmtMin = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h ${Math.round(m % 60)}m` : `${Math.round(m)}m`)
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const JUMPS: [string, string][] = [['glance', 'Summary'], ['trends', 'Trends'], ['projects', 'Projects'], ['rhythm', 'Rhythm'], ['timeline', 'Timeline'], ['calendar', 'Calendar'], ['tasks', 'Top tasks'], ['sessions', 'Sessions']]

function Delta({ cur, prev }: { cur: number; prev: number }) {
  const d = delta(cur, prev)
  if (d === null) return <small className="delta">–</small>
  return <small className={`delta ${d >= 0 ? 'up' : 'down'}`}>{d >= 0 ? '▲' : '▼'} {Math.abs(Math.round(d))}%</small>
}
function Change({ cur, prev }: { cur: number; prev: number }) {
  const d = pctChange(cur, prev)
  return d === null ? null : <small className={`delta ${d >= 0 ? 'up' : 'down'}`}>{d >= 0 ? '▲' : '▼'} {Math.abs(Math.round(d))}% <span className="vs">vs previous</span></small>
}

const shiftMonth = (m: string, by: number) => { const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1 + by, 1)); return d.toISOString().slice(0, 7) }

const HEAT_KEY = 'focus-todo-heat-days'
const HEAT_RANGES = [{ days: 30, label: '30 days', short: '30 days' }, { days: 90, label: '3 months', short: '3 months' }, { days: 365, label: '12 months', short: '12 months' }]
const readHeatDays = () => { try { const v = Number(localStorage.getItem(HEAT_KEY)); if (HEAT_RANGES.some((x) => x.days === v)) return v } catch { /* default */ } return 30 }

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
  const [showAllTasks, setShowAllTasks] = useState(false)
  const today = dayKey(Date.now(), tz)
  const [tlDay, setTlDay] = useState(today)
  const [calMonth, setCalMonth] = useState(today.slice(0, 7))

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
  // The calendar defaults to the last 30 days; the choice is remembered on this device only.
  const [heatDays, setHeatDays] = useState(readHeatDays)
  const chooseHeat = (d: number) => { setHeatDays(d); try { localStorage.setItem(HEAT_KEY, String(d)) } catch { /* it just will not be remembered */ } }
  useEffect(() => { const el = heatRef.current; if (el) el.scrollLeft = el.scrollWidth }, [heatDays]) // open on the most recent weeks

  const data: Data = useMemo(() => ({ sessions, tasks, projects }), [sessions, tasks, projects])

  const range: DayRange = useMemo(() => {
    if (preset === 'all') return { from: firstDay(data, tz, today), to: today }
    if (preset === 'custom') return custom.from && custom.to && custom.from <= custom.to ? custom : { from: addDays(today, -29), to: today }
    const n = { '7d': 7, '30d': 30, '90d': 90, '365d': 365 }[preset]
    return { from: addDays(today, -(n - 1)), to: today }
  }, [preset, custom, data, tz, today])

  // A project keeps the same colour in every chart (its position in the project list), so "Work" is always the same hue.
  const colorOf = (id: string) => (id === 'other' ? '#9a9aa6' : PALETTE[Math.max(0, projects.findIndex((p) => p.id === id)) % PALETTE.length])

  const r = useMemo(() => {
    const cards = (['today', 'week', 'month'] as Period[]).map((p) => {
      const { current, previous } = period(p, today)
      return { p, cur: kpi(data, tz, current, projectId), prev: kpi(data, tz, previous, projectId) }
    })
    const all = kpi(data, tz, { from: '0000-01-01', to: today }, projectId)
    const bucket: Bucket = autoBucket(range)
    const pid = projectId === 'all' ? undefined : projectId
    const hours = byHour(data, tz, range, projectId)
    const bestHour = hours.some((v) => v > 0) ? hours.reduce((bi, v, i, a) => (v > a[bi] ? i : bi), 0) : null
    const cur = rangeDetail(data, tz, range, today, goal, pid), prev = rangeDetail(data, tz, previousRange(range), today, goal, pid)
    const weekday = weekdayStats(data, tz, range, today, pid), projTimes = projectTimes(data, tz, range, pid)
    const days = daysBetween(range.from, range.to)
    return {
      cards, all, bucket, cur, prev, weekday, projTimes, hours, bestHour,
      stacked: trendByProject(data, tz, range, bucket, pid),
      cum: cumulative(data, tz, range, pid),
      punch: punchCard(data, tz, range, pid),
      hist: lengthHistogram(data, tz, range, pid),
      top: topTasks(data, tz, range, pid, 30),
      week: weekTimeline(data, tz, tlDay, 7, pid),
      dist: distribution(data, tz, range, dist, projectId),
      heat: heatmap(data, tz, today, projectId, heatDays),
      streak: streakStats(data, tz, today, goal, projectId),
      eff: efficiency(data, projectId),
      notes: insights({ cur, prev, weekday, bestHour, projects: projTimes, label: preset === 'all' || days > 400 ? 'period' : `${days} days` }),
    }
  }, [data, tz, projectId, range, dist, tlDay, today, goal, preset, heatDays])

  const cal = useMemo(() => monthCalendar(data, tz, calMonth, today, projectId === 'all' ? undefined : projectId), [data, tz, calMonth, today, projectId])
  const calMax = Math.max(0, ...cal.weeks.flat().map((c) => c.minutes))

  const todayCard = r.cards[0].cur
  const goalPct = goal && goal.target > 0 ? Math.min(100, ((goal.metric === 'minutes' ? todayCard.focusMin : todayCard.pomodoros) / goal.target) * 100) : null
  const labelFor = (k: string) => (r.bucket === 'month' ? k : k.slice(5))
  const monthTitle = new Date(`${calMonth}-15T12:00:00Z`).toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' })
  const { cur, prev } = r

  // Nothing recorded yet at all (checked across ALL projects, so filtering to an empty project never hides the toolbar).
  if (!sessions.some((x) => !x.deleted)) return <><EmptyStats /><section className="panel"><h3>Log time you worked without the timer</h3><SessionLog /></section></>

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
      {/* the page is long, so a sticky row of links jumps straight to a section */}
      <nav className="report-jump" aria-label="Jump to a section">
        {JUMPS.map(([id, text]) => (
          <button key={id} onClick={() => document.getElementById(`sec-${id}`)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })}>{text}</button>
        ))}
      </nav>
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
            {r.cards.map(({ p, cur: c, prev: pv }) => (
              <div className="card" key={p}>
                <h4>{p === 'today' ? 'Today' : p === 'week' ? 'This week' : 'This month'}</h4>
                <div className="big">{c.pomodoros} <span>🍅</span></div>
                <Delta cur={c.pomodoros} prev={pv.pomodoros} />
                <div>{fmtMin(c.focusMin)} focus <Delta cur={c.focusMin} prev={pv.focusMin} /></div>
                <div>{c.tasksCompleted} tasks done</div>
              </div>
            ))}
            <div className="card">
              <h4>All time</h4>
              <div className="big">{r.all.pomodoros} <span>🍅</span></div>
              <div>{fmtMin(r.all.focusMin)} focus</div>
              <div>{r.all.tasksCompleted} tasks done</div>
            </div>
          </div>
        </section>

        <section className="rsec span-all" id="sec-glance" data-section="glance">
          <h3>Selected range <small>({range.from} → {range.to})</small></h3>
          <div className="kpis detail-kpis">
            <div className="card"><h4>Focus time</h4><div className="big">{fmtMin(cur.minutes)}</div><Change cur={cur.minutes} prev={prev.minutes} /></div>
            <div className="card"><h4>Sessions</h4><div className="big">{cur.sessions}</div><Change cur={cur.sessions} prev={prev.sessions} /></div>
            <div className="card"><h4>Active days</h4><div className="big">{cur.activeDays}<span>/{cur.totalDays}</span></div><small className="muted">{Math.round(cur.consistency * 100)}% of days</small></div>
            <div className="card"><h4>Avg per active day</h4><div className="big">{fmtMin(cur.avgPerActiveDay)}</div><Change cur={cur.avgPerActiveDay} prev={prev.avgPerActiveDay} /></div>
            <div className="card"><h4>Completion rate</h4><div className="big">{cur.completionRate === null ? '–' : `${Math.round(cur.completionRate * 100)}%`}</div><small className="muted">{cur.interrupted} given up</small></div>
            <div className="card"><h4>Avg session</h4><div className="big">{fmtMin(cur.avgSessionMin)}</div><small className="muted">longest {fmtMin(cur.longestSessionMin)}</small></div>
            <div className="card"><h4>Best day</h4><div className="big">{cur.bestDay ? fmtMin(cur.bestDay.minutes) : '–'}</div><small className="muted">{cur.bestDay ? new Date(`${cur.bestDay.day}T12:00:00Z`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }) : 'no focus yet'}</small></div>
            <div className="card"><h4>{cur.goalDays === null ? 'Tasks done' : 'Goal days'}</h4><div className="big">{cur.goalDays === null ? cur.tasksDone : <>{cur.goalDays}<span>/{cur.totalDays}</span></>}</div>{cur.goalDays === null ? <Change cur={cur.tasksDone} prev={prev.tasksDone} /> : <small className="muted">{cur.tasksDone} tasks done</small>}</div>
          </div>
          <ul className="insights" aria-label="Insights">
            {r.notes.map((n) => <li key={n}><span aria-hidden="true">✨</span> {n}</li>)}
          </ul>
        </section>

        <section className="rsec span-all" id="sec-trends">
          <h3>Trend <small>(per {r.bucket}, by project)</small></h3>
          {r.stacked.points.every((t) => t.total === 0) ? (
            <div className="chart-empty">
              <p>No focus time in this range.</p>
              {preset !== 'all' && <button onClick={() => setPreset('all')}>Show all time</button>}
            </div>
          ) : (
            <>
              <StackedBars points={r.stacked.points} series={r.stacked.series} colorOf={colorOf} labelFor={labelFor} label={`Focus minutes per ${r.bucket}, stacked by project`} />
              <ul className="legend-row">{r.stacked.series.map((s) => <li key={s.id}><span className="dot" style={{ background: colorOf(s.id) }} />{s.name}</li>)}</ul>
            </>
          )}
        </section>

        <section className="rsec" id="sec-projects">
          <h3>Project time</h3>
          {r.projTimes.length === 0 ? <div className="chart-empty compact"><p>No focus time in this range.</p></div> : (
            <HBars label="Focus time per project" rows={r.projTimes.slice(0, 8).map((p) => ({
              id: p.id, label: p.name, value: p.minutes, display: `${fmtMin(p.minutes)} · ${Math.round(p.share * 100)}%`, color: colorOf(p.id),
              sub: `${p.sessions} session${p.sessions === 1 ? '' : 's'}${p.tasksDone ? ` · ${p.tasksDone} task${p.tasksDone === 1 ? '' : 's'} done` : ''}`,
            }))} />
          )}
        </section>

        <section className="rsec">
          <h3>Growth <small>(running total)</small></h3>
          {r.cum.length === 0 || r.cum.at(-1)!.total === 0 ? <div className="chart-empty compact"><p>No focus time in this range.</p></div> : (
            <LineArea label="Cumulative focus minutes" points={r.cum.map((p) => ({ label: p.day.slice(5), value: p.total }))} />
          )}
        </section>

        <section className="rsec">
          <h3>Distribution</h3>
          <div className="seg"><button className={dist === 'project' ? 'on' : ''} onClick={() => setDist('project')}>by project</button><button className={dist === 'task' ? 'on' : ''} onClick={() => setDist('task')}>by task</button></div>
          <div className="dist">
            <Donut center={fmtMin(r.dist.reduce((a, x) => a + x.min, 0))} label={`Focus time by ${dist}`} slices={r.dist.map((s) => ({ label: s.label, value: s.min }))}
              colors={dist === 'project' ? r.dist.map((s) => colorOf(s.id)) : undefined} />
            <ul>
              {r.dist.slice(0, 8).map((s, i) => (
                <li key={s.id}><span className="dot" style={{ background: dist === 'project' ? colorOf(s.id) : PALETTE[i % PALETTE.length] }} />{s.label}<b>{fmtMin(s.min)}</b></li>
              ))}
              {r.dist.length === 0 && <li className="empty">No focus time in this range.</li>}
            </ul>
          </div>
        </section>

        <section className="rsec" id="sec-rhythm">
          <h3>Weekly rhythm <small>(average per weekday)</small></h3>
          {r.weekday.best === null ? <div className="chart-empty compact"><p>No focus time in this range yet.</p></div> : (
            <>
              <BarChart unit="min avg" label="Average focus minutes by weekday" points={r.weekday.days.map((d, i) => ({ label: WEEKDAYS[i], value: d.avgMinutes }))} />
              <p className="summary">Your strongest day is <b>{WEEKDAYS[r.weekday.best]}</b> ({fmtMin(r.weekday.days[r.weekday.best].avgMinutes)} on average).</p>
            </>
          )}
        </section>

        <section className="rsec span-all">
          <h3>When in the week you focus <small>(weekday × hour started)</small></h3>
          {r.punch.max === 0 ? <div className="chart-empty compact"><p>No focus time in this range yet.</p></div> : <PunchCard grid={r.punch.grid} max={r.punch.max} />}
        </section>

        <section className="rsec span-all" id="sec-timeline">
          <div className="forest-head">
            <h3>Timeline <small>(7 days)</small></h3>
            <label className="inline-field">ending <input type="date" value={tlDay} max={today} onChange={(e) => setTlDay(e.target.value || today)} aria-label="Timeline last day" /></label>
          </div>
          <WeekTimeline rows={r.week} colorOf={colorOf} />
          <p className="legend"><i className="block-done-sw" /> completed (colour = project) <i className="block-abandoned-sw" /> interrupted</p>
        </section>

        <section className="rsec" id="sec-calendar">
          <h3>Calendar</h3>
          <MonthCalendar weeks={cal.weeks} max={calMax} title={monthTitle} onPrev={() => setCalMonth(shiftMonth(calMonth, -1))} onNext={() => setCalMonth(shiftMonth(calMonth, 1))} canNext={calMonth < today.slice(0, 7)} />
          <p className="hint">{cal.sessions ? <><b>{fmtMin(cal.minutes)}</b> in {cal.sessions} sessions on {cal.activeDays} days this month.</> : 'No focus sessions this month.'}</p>
        </section>

        <section className="rsec">
          <h3>Session length</h3>
          {cur.sessions === 0 ? <div className="chart-empty compact"><p>No sessions in this range.</p></div> : (
            <>
              <BarChart unit="sessions" label="Number of sessions by length" points={r.hist.map((b) => ({ label: b.label, value: b.count }))} />
              <p className="summary">Average <b>{fmtMin(cur.avgSessionMin)}</b>, longest <b>{fmtMin(cur.longestSessionMin)}</b>{cur.completionRate !== null && <>, you finished <b>{Math.round(cur.completionRate * 100)}%</b> of what you started</>}.</p>
            </>
          )}
        </section>

        <section className="rsec span-all">
          <div className="rsec-head">
            <h3>Last {HEAT_RANGES.find((x) => x.days === heatDays)?.label}</h3>
            <div className="seg" role="group" aria-label="Calendar range">
              {HEAT_RANGES.map((x) => <button key={x.days} className={x.days === heatDays ? 'on' : ''} aria-pressed={x.days === heatDays} onClick={() => chooseHeat(x.days)}>{x.short}</button>)}
            </div>
          </div>
          <div className="heat-wrap" ref={heatRef}><Heatmap cells={r.heat.cells} max={r.heat.max} /></div>
          {r.heat.max === 0 && <p className="hint">Days you focus will light up here.</p>}
        </section>

        <section className="rsec">
          <h3>Best time of day</h3>
          {r.bestHour !== null ? (
            <>
              <BarChart label="Focus minutes by hour of day" points={r.hours.map((v, i) => ({ label: String(i), value: v }))} />
              <p className="summary">You focus most around <b>{String(r.bestHour).padStart(2, '0')}:00</b>.</p>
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

        <section className="rsec span-all" id="sec-tasks">
          <h3>Top tasks <small>(by focus time in this range)</small></h3>
          {r.eff.ratio !== null && <p className="summary">Overall you spend <b>{Math.round(r.eff.ratio * 100)}%</b> of the pomodoros you estimate {r.eff.ratio > 1 ? '(tasks take longer than planned)' : '(on or under plan)'}.</p>}
          {r.top.length === 0 ? <p className="empty">Focus on a task to see it here.</p> : (
            <table className="eff">
              <thead><tr><th>Task</th><th>Project</th><th>Focus time</th><th>Sessions</th><th title="Estimated pomodoros">Est.</th><th title="Finished pomodoros, all time">Done</th></tr></thead>
              <tbody>
                {r.top.slice(0, showAllTasks ? 30 : 6).map((t) => (
                  <tr key={t.id} className={t.completed ? 'done-row' : ''}><td>{t.title}</td><td>{t.project}</td><td>{fmtMin(t.minutes)}</td><td>{t.sessions}</td><td>{t.estimate}</td><td className={t.actual > t.estimate ? 'over' : ''}>{t.actual}</td></tr>
                ))}
              </tbody>
            </table>
          )}
          {r.top.length > 6 && <button className="link-btn" onClick={() => setShowAllTasks(!showAllTasks)}>{showAllTasks ? 'Show fewer' : `Show all ${Math.min(30, r.top.length)} tasks`}</button>}
        </section>

        <section className="rsec span-all" id="sec-sessions">
          <h3>Sessions <small>(fix a mistake or add time you forgot to track)</small></h3>
          <SessionLog />
        </section>
      </div>
    </div>
  )
}

export type { Kpi }
