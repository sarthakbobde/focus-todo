import { useMemo, useState } from 'react'
import { SMART_LISTS, inSmartList, type SmartList } from '../smartLists'
import { useStore } from '../store'
import { dayKey } from '../time'
import type { Repeat } from '../types'

export function Tasks() {
  const { tasks: allTasks, sessions, projects, activeTaskId, addTask, addProject, toggleTask, removeTask, setActiveTask } = useStore()
  const tz = useStore((s) => s.settings.timeZone)
  const [title, setTitle] = useState('')
  const [estimate, setEstimate] = useState(1)
  const [projectId, setProjectId] = useState('inbox')
  const [filter, setFilter] = useState<string>('all')
  const [list, setList] = useState<SmartList>('all')
  const [priority, setPriority] = useState<0 | 1 | 2 | 3>(0)
  const [dueDate, setDueDate] = useState('')
  const [repeat, setRepeat] = useState<Repeat>('none')

  const today = dayKey(Date.now(), tz)
  const byProject = useMemo(() => allTasks.filter((t) => filter === 'all' || t.projectId === filter), [allTasks, filter])
  const counts = useMemo(
    () => Object.fromEntries(SMART_LISTS.map((l) => [l.id, byProject.filter((t) => inSmartList(t, l.id, today)).length])),
    [byProject, today],
  )
  const visible = byProject
    .filter((t) => inSmartList(t, list, today))
    // open first, then by due date (undated last), then priority
    .sort((a, b) => +a.completed - +b.completed || (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') || b.priority - a.priority)

  // Pomodoro count is derived from the session log (mergeable), not a stored counter.
  const doneCount = (id: string) => sessions.filter((x) => x.taskId === id && !x.deleted && (x.status ?? 'completed') === 'completed').length

  return (
    <section className="tasks">
      <div className="row">
        <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Project">
          <option value="all">All projects</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <button onClick={() => { const n = prompt('Project name'); if (n?.trim()) addProject(n.trim()) }}>+ Project</button>
      </div>

      <div className="chips" role="tablist" aria-label="Smart lists">
        {SMART_LISTS.map((l) => (
          <button key={l.id} role="tab" aria-selected={list === l.id} className={`${list === l.id ? 'on' : ''} ${l.id === 'overdue' && counts.overdue ? 'warn' : ''}`} onClick={() => setList(l.id)}>
            {l.label} {l.id !== 'all' && counts[l.id] > 0 && <span className="badge">{counts[l.id]}</span>}
          </button>
        ))}
      </div>

      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          if (!title.trim()) return
          addTask({ title: title.trim(), projectId, estimate, priority, dueDate: dueDate || null, repeat: dueDate ? repeat : 'none' })
          setTitle(''); setDueDate(''); setRepeat('none')
        }}
      >
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add a task…" />
        <select value={projectId} onChange={(e) => setProjectId(e.target.value)} aria-label="Task project">
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <input type="number" min={1} max={20} value={estimate} onChange={(e) => setEstimate(+e.target.value || 1)} title="Estimated pomodoros" />
        <button>Add</button>
      </form>
      <div className="row wrap">
        <select value={priority} onChange={(e) => setPriority(+e.target.value as 0 | 1 | 2 | 3)} title="Priority">
          <option value={0}>No priority</option><option value={1}>Low</option><option value={2}>Medium</option><option value={3}>High</option>
        </select>
        <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} title="Due date" />
        <select value={repeat} disabled={!dueDate} onChange={(e) => setRepeat(e.target.value as Repeat)} title="Repeat (needs a due date)">
          <option value="none">No repeat</option><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option>
        </select>
      </div>

      <ul>
        {visible.map((t) => (
          <li key={t.id} className={`${t.completed ? 'completed' : ''} ${t.id === activeTaskId ? 'active' : ''}`}>
            <input type="checkbox" checked={t.completed} onChange={() => toggleTask(t.id)} aria-label={`Complete ${t.title}`} />
            <span className="title" onClick={() => setActiveTask(t.id === activeTaskId ? null : t.id)}>{t.title}</span>
            {t.priority > 0 && <span className={`prio p${t.priority}`} title="Priority">{'!'.repeat(t.priority)}</span>}
            {t.dueDate && <span className={`count ${!t.completed && t.dueDate < today ? 'late' : ''}`}>📅 {t.dueDate}{t.repeat && t.repeat !== 'none' ? ' 🔁' : ''}</span>}
            <span className="count">🍅 {doneCount(t.id)}/{t.estimate}</span>
            <button onClick={() => removeTask(t.id)} aria-label="Delete">✕</button>
          </li>
        ))}
        {visible.length === 0 && <li className="empty">Nothing here. Click a task to make it the active focus target.</li>}
      </ul>
    </section>
  )
}
