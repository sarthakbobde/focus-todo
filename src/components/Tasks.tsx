import { useState } from 'react'
import { useStore } from '../store'

export function Tasks() {
  const { tasks: allTasks, sessions, projects, activeTaskId, addTask, addProject, toggleTask, removeTask, setActiveTask } = useStore()
  const [title, setTitle] = useState('')
  const [estimate, setEstimate] = useState(1)
  const [projectId, setProjectId] = useState('inbox')
  const [filter, setFilter] = useState<string>('all')
  const [priority, setPriority] = useState<0 | 1 | 2 | 3>(0)
  const [dueDate, setDueDate] = useState('')

  const tasks = allTasks.filter((t) => !t.deleted)
  const visible = tasks.filter((t) => filter === 'all' || t.projectId === filter)
  // Pomodoro count is derived from the session log (mergeable), not a stored counter.
  const doneCount = (id: string) => sessions.filter((x) => x.taskId === id && !x.deleted && (x.status ?? 'completed') === 'completed').length

  return (
    <section className="tasks">
      <div className="row">
        <select value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="all">All projects</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <button onClick={() => { const n = prompt('Project name'); if (n?.trim()) addProject(n.trim()) }}>+ Project</button>
      </div>

      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          if (!title.trim()) return
          addTask({ title: title.trim(), projectId, estimate, priority, dueDate: dueDate || null })
          setTitle('')
          setDueDate('')
        }}
      >
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add a task…" />
        <select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <input type="number" min={1} max={20} value={estimate} onChange={(e) => setEstimate(+e.target.value || 1)} title="Estimated pomodoros" />
        <button>Add</button>
      </form>
      <div className="row">
        <select value={priority} onChange={(e) => setPriority(+e.target.value as 0 | 1 | 2 | 3)} title="Priority">
          <option value={0}>No priority</option><option value={1}>Low</option><option value={2}>Medium</option><option value={3}>High</option>
        </select>
        <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} title="Due date" />
      </div>

      <ul>
        {visible.map((t) => (
          <li key={t.id} className={`${t.completed ? 'completed' : ''} ${t.id === activeTaskId ? 'active' : ''}`}>
            <input type="checkbox" checked={t.completed} onChange={() => toggleTask(t.id)} />
            <span className="title" onClick={() => setActiveTask(t.id === activeTaskId ? null : t.id)}>{t.title}</span>
            {t.dueDate && <span className="count">📅 {t.dueDate}</span>}
            <span className="count">🍅 {doneCount(t.id)}/{t.estimate}</span>
            <button onClick={() => removeTask(t.id)} aria-label="Delete">✕</button>
          </li>
        ))}
        {visible.length === 0 && <li className="empty">No tasks yet. Click a task to make it the active focus target.</li>}
      </ul>
    </section>
  )
}
