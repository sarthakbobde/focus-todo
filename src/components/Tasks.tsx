import { useEffect, useMemo, useRef, useState } from 'react'
import { parseQuickAdd } from '../quickAdd'
import { SMART_LISTS, inSmartList, type SmartList } from '../smartLists'
import { useStore } from '../store'
import { useUi } from '../ui'
import { addDays, dayKey } from '../time'
import type { Repeat, Task } from '../types'
import { progress } from '../taskDetails'
import { Icon } from './icons'
import { TaskDetails } from './TaskDetails'

const SHOW_DONE_KEY = 'focus-todo-show-done'

export function Tasks() {
  const { tasks: allTasks, sessions, projects, activeTaskId, addTask, addProject, toggleTask, removeTask, setActiveTask, status, mode, setMode, start, pause } = useStore()
  // One tap to work on a task: pick it and start a focus session (from a break, switch to focus first). While it runs, the same button pauses.
  const play = (id: string) => {
    if (status === 'idle') { if (mode === 'short' || mode === 'long') setMode('focus'); setActiveTask(id); start() }
    else if (id === activeTaskId && status === 'running') pause()
    else if (id === activeTaskId) start() // paused: resume
    else setActiveTask(id) // a session is in progress: only move it to this task
  }
  const tz = useStore((s) => s.settings.timeZone)
  const [text, setText] = useState('')
  const [opts, setOpts] = useState(false)
  const [estimate, setEstimate] = useState(1)
  const [projectId, setProjectId] = useState('inbox')
  const [filter, setFilter] = useState<string>('all')
  const [list, setList] = useState<SmartList>('all')
  // Finished tasks are hidden unless you ask for them; the choice is remembered on this device.
  const [showDone, setShowDone] = useState(() => { try { return localStorage.getItem(SHOW_DONE_KEY) === '1' } catch { return false } })
  const chooseShowDone = (v: boolean) => { setShowDone(v); try { localStorage.setItem(SHOW_DONE_KEY, v ? '1' : '0') } catch { /* it just will not be remembered */ } }
  const [priority, setPriority] = useState<0 | 1 | 2 | 3>(0)
  const [dueDate, setDueDate] = useState('')
  const [repeat, setRepeat] = useState<Repeat>('none')
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set())
  const toggleOpen = (id: string) => setExpanded((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n })

  // A task you just ticked stays visible, struck through, for a moment (so you see it land, and can untick a slip) before it is hidden.
  const [fading, setFading] = useState<Set<string>>(() => new Set())
  const tick = (id: string, wasDone: boolean) => {
    toggleTask(id)
    if (wasDone) return
    setFading((f) => new Set(f).add(id))
    setTimeout(() => setFading((f) => { const n = new Set(f); n.delete(id); return n }), 1400)
  }

  const inputRef = useRef<HTMLInputElement>(null)
  // The command palette can hand over text to start a task with (for example "#Work ").
  const draft = useUi((u) => u.draft)
  useEffect(() => { if (draft !== null) { setText(draft); useUi.getState().setDraft(null) } }, [draft])
  // The hint chips are real: clicking one types its shortcut into the field (project chips use your own project names).
  const shortcuts = [
    { token: '!high', title: 'High priority' },
    ...projects.filter((p) => p.id !== 'inbox').slice(0, 3).map((p) => ({ token: `#${p.name.split(' ')[0]}`, title: `Put in the ${p.name} project` })),
    { token: '@today', title: 'Due today' }, { token: '@tomorrow', title: 'Due tomorrow' },
    { token: '~3', title: 'Estimate 3 pomodoros' }, { token: '*weekly', title: 'Repeat every week (uses the due date)' },
  ]
  const insert = (token: string) => { setText((t) => `${t}${t && !t.endsWith(' ') ? ' ' : ''}${token} `); inputRef.current?.focus() }

  // While you type "#xx", matching projects are offered as clickable completions (Inbox included).
  const tagMatch = /(^|\s)#(\S*)$/.exec(text)
  const tagChoices = tagMatch
    ? projects.filter((p) => p.name.replace(/\s+/g, '').toLowerCase().startsWith(tagMatch[2].toLowerCase())).slice(0, 6)
    : []
  const pickProject = (name: string) => { setText((t) => t.replace(/#\S*$/, `#${name.split(' ')[0]} `)); inputRef.current?.focus() }

  const today = dayKey(Date.now(), tz)
  const parsed = useMemo(() => parseQuickAdd(text, projects, today), [text, projects, today])
  const byProject = useMemo(() => allTasks.filter((t) => filter === 'all' || t.projectId === filter), [allTasks, filter])
  const counts = useMemo(
    () => Object.fromEntries(SMART_LISTS.map((l) => [l.id, byProject.filter((t) => inSmartList(t, l.id, today)).length])),
    [byProject, today],
  )
  const doneTotal = useMemo(() => byProject.filter((t) => !t.deleted && t.completed).length, [byProject])
  // Ticking a repeating task creates its next copy for a later day. That copy waits out of "All" until its day (Tomorrow and Upcoming still list it); a brand-new repeating task is never hidden.
  const resting = (t: Task) => list === 'all' && !t.completed && t.id.includes(':next:') && !!t.dueDate && t.dueDate > today
  const restingCount = useMemo(() => byProject.filter((t) => !t.deleted && resting(t)).length, [byProject, list, today]) // eslint-disable-line react-hooks/exhaustive-deps
  const visible = byProject
    .filter((t) => inSmartList(t, list, today) && !resting(t) && (showDone || !t.completed || fading.has(t.id)))
    // open first, then by due date (undated last), then priority
    .sort((a, b) => +a.completed - +b.completed || (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') || b.priority - a.priority)

  // Pomodoro count is derived from the session log (mergeable), not a stored counter.
  const doneCount = useMemo(() => {
    const m = new Map<string, number>()
    for (const x of sessions) if (x.taskId && !x.deleted && (x.status ?? 'completed') === 'completed') m.set(x.taskId, (m.get(x.taskId) ?? 0) + 1)
    return m
  }, [sessions])

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!parsed.title) return // nothing left to name the task
    // Shortcuts typed in the sentence win over the Options panel.
    const due = parsed.dueDate ?? (dueDate || null)
    addTask({
      title: parsed.title,
      projectId: parsed.projectId ?? projectId,
      estimate: parsed.estimate ?? estimate,
      priority: parsed.priority ?? priority,
      dueDate: due,
      repeat: due ? (parsed.repeat ?? repeat) : 'none',
    })
    setText(''); setDueDate(''); setRepeat('none'); setPriority(0); setEstimate(1)
  }

  const dueLabel = (d: string) => (d === today ? 'Today' : d === addDays(today, 1) ? 'Tomorrow' : d)

  return (
    <section className="tasks">
      <form className="quick" onSubmit={submit}>
        <div className="quick-row">
          <input id="quick-add" ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a task…" autoComplete="off" aria-describedby="quick-hint" />
          <button className="primary" disabled={!parsed.title}><Icon name="plus" /> Add</button>
          <button type="button" className={opts ? 'on' : ''} aria-expanded={opts} onClick={() => setOpts(!opts)}>Options</button>
        </div>
        {tagChoices.length > 0 && (
          <div className="chips-preview" role="listbox" aria-label="Project suggestions">
            {tagChoices.map((p) => <button key={p.id} type="button" role="option" aria-selected="false" className="hint-chip" onClick={() => pickProject(p.name)}>#{p.name.split(' ')[0]}</button>)}
          </div>
        )}
        {parsed.chips.length > 0 && (
          <div className="chips-preview" aria-live="polite">
            {parsed.chips.map((c, i) => <span key={i} className={`pill ${c.kind}`}>{c.label}</span>)}
          </div>
        )}
        <div id="quick-hint" className="shortcut-row">
          <span className="hint">Click to add:</span>
          {shortcuts.map((c) => <button key={c.token} type="button" className="hint-chip" title={c.title} onClick={() => insert(c.token)}>{c.token}</button>)}
          {projects.every((p) => p.id === 'inbox') && <span className="hint" title="Create one with + Project, then type #name">#project needs a project first</span>}
        </div>
        {opts && (
          <div className="options">
            <label>Project
              <select value={projectId} onChange={(e) => setProjectId(e.target.value)} title="Project">
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
            <label>Estimate
              <input type="number" min={1} max={20} value={estimate} onChange={(e) => setEstimate(+e.target.value || 1)} title="Estimated pomodoros" />
            </label>
            <label>Priority
              <select value={priority} onChange={(e) => setPriority(+e.target.value as 0 | 1 | 2 | 3)} title="Priority">
                <option value={0}>None</option><option value={1}>Low</option><option value={2}>Medium</option><option value={3}>High</option>
              </select>
            </label>
            <label>Due
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} title="Due date" />
            </label>
            <label>Repeat
              <select value={repeat} disabled={!dueDate && !parsed.dueDate} onChange={(e) => setRepeat(e.target.value as Repeat)} title="Repeat (needs a due date)">
                <option value="none">Never</option><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option>
              </select>
            </label>
          </div>
        )}
      </form>

      <div className="toolbar">
        <div className="chips" role="tablist" aria-label="Smart lists">
          {SMART_LISTS.map((l) => (
            <button key={l.id} role="tab" aria-selected={list === l.id} className={`${list === l.id ? 'on' : ''} ${l.id === 'overdue' && counts.overdue ? 'warn' : ''}`} onClick={() => setList(l.id)}>
              {l.label} {l.id !== 'all' && counts[l.id] > 0 && <span className="badge">{counts[l.id]}</span>}
            </button>
          ))}
        </div>
        <div className="project-filter">
          <label className={`show-done ${showDone ? 'on' : ''}`} title="Finished tasks are hidden by default">
            <input type="checkbox" checked={showDone} onChange={(e) => chooseShowDone(e.target.checked)} /> Show completed{doneTotal > 0 && <span className="badge">{doneTotal}</span>}
          </label>
          <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Project">
            <option value="all">All projects</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <button onClick={() => { const n = prompt('Project name'); if (n?.trim()) addProject(n.trim()) }}>+ Project</button>
        </div>
      </div>

      <ul className="task-list">
        {visible.map((t) => {
          const done = doneCount.get(t.id) ?? 0, sub = progress(t.subtasks), open = expanded.has(t.id)
          return (
            <li key={t.id} className={`task ${t.completed ? 'completed' : ''} ${t.id === activeTaskId ? 'active' : ''}`}>
              <input type="checkbox" checked={t.completed} onChange={() => tick(t.id, t.completed)} aria-label={`Complete ${t.title}`} />
              <div className="task-body">
                <button type="button" className="title" onClick={() => setActiveTask(t.id === activeTaskId ? null : t.id)} title="Click to focus on this task">{t.title}</button>
                <div className="meta">
                  {t.priority > 0 && <span className={`prio p${t.priority}`}>{['', 'Low', 'Medium', 'High'][t.priority]}</span>}
                  {t.dueDate && <span className={`due ${!t.completed && t.dueDate < today ? 'late' : ''}`}><Icon name="calendar" size={13} /> {dueLabel(t.dueDate)}</span>}
                  {t.repeat && t.repeat !== 'none' && <span className="due"><Icon name="repeat" size={13} /> {t.repeat}</span>}
                  {sub.total > 0 && <span className={`due sub-pill ${sub.done === sub.total ? 'all' : ''}`} title={`${sub.done} of ${sub.total} sub-tasks done`} data-testid="sub-progress">☑ {sub.done}/{sub.total}</span>}
                  {t.notes && <span className="due" title="Has notes">📝</span>}
                  <span className={`pomos ${done > t.estimate ? 'over' : ''}`} title={`${done} of ${t.estimate} pomodoros`}>
                    {/* dots show progress against the estimate (capped, so a long-running task cannot flood the row) */}
                    {Array.from({ length: Math.min(Math.max(t.estimate, 1), 8) }, (_, i) => <i key={i} className={i < Math.min(done, 8) ? 'on' : ''} />)}
                    <b>{done}/{t.estimate}</b>
                  </span>
                </div>
              </div>
              {t.id === activeTaskId && <span className="focusing">Focusing</span>}
              {!t.completed && (() => {
                const mine = t.id === activeTaskId, running = mine && status === 'running'
                const label = running ? 'Pause' : mine && status === 'paused' ? 'Resume' : status === 'idle' ? 'Start focusing' : 'Switch the timer to this task'
                return <button className={`icon-btn play ${running ? 'on' : ''}`} onClick={() => play(t.id)} aria-label={`${label}: ${t.title}`} title={label} data-play={t.id}><Icon name={running ? 'pause' : 'play'} size={16} /></button>
              })()}
              <button className="icon-btn" onClick={() => toggleOpen(t.id)} aria-expanded={open} aria-label={`${open ? 'Hide' : 'Show'} details for ${t.title}`} title="Notes and sub-tasks"><Icon name="more" size={16} /></button>
              <button className="icon-btn" onClick={() => removeTask(t.id)} aria-label="Delete" title="Delete"><Icon name="trash" size={16} /></button>
              {open && <TaskDetails task={t} />}
            </li>
          )
        })}
      </ul>
      {restingCount > 0 && <p className="hint resting-note" data-testid="resting-note">{restingCount} repeating task{restingCount === 1 ? ' is' : 's are'} done for today and come back on {restingCount === 1 ? 'its' : 'their'} day (see Tomorrow or Upcoming).</p>}
      {visible.length === 0 && (
        <div className="empty-state">
          <div className="emoji">{allTasks.some((t) => !t.deleted) ? '🎉' : '🍅'}</div>
          <p><b>{allTasks.some((t) => !t.deleted) ? (doneTotal > 0 && !showDone ? 'All done here. 🎉' : 'Nothing in this list.') : 'No tasks yet.'}</b></p>
          {doneTotal > 0 && !showDone && <p><button onClick={() => chooseShowDone(true)}>Show {doneTotal} completed task{doneTotal === 1 ? '' : 's'}</button></p>}
          <p>Type a task above and press Enter. Try <code>Write report !high @tomorrow ~3</code>.</p>
        </div>
      )}
    </section>
  )
}
