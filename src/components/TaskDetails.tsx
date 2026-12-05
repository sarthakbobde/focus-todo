import { useState } from 'react'
import { useStore } from '../store'
import { NOTES_MAX, SUBTASKS_MAX, SUBTASK_TITLE_MAX, progress, removeSubtask, toggleSubtask, withSubtask } from '../taskDetails'
import type { Task } from '../types'

// The expanded part of a task: notes and a checklist. Notes are saved when you leave the box (not on every keystroke, which
// would write and sync on each letter); checklist changes save immediately.
export function TaskDetails({ task }: { task: Task }) {
  const updateTask = useStore((s) => s.updateTask)
  const [notes, setNotes] = useState(task.notes ?? '')
  const [item, setItem] = useState('')
  const list = task.subtasks ?? []
  const p = progress(list)
  const saveNotes = () => { if (notes !== (task.notes ?? '')) updateTask(task.id, { notes }) }
  const add = () => { const next = withSubtask(list, item, crypto.randomUUID()); if (next !== list) updateTask(task.id, { subtasks: next }); setItem('') }

  return (
    <div className="task-details" data-testid="task-details">
      <div className="subtasks">
        {p.total > 0 && <div className="sub-progress"><div className="meter" role="progressbar" aria-label="Checklist progress" aria-valuenow={p.done} aria-valuemin={0} aria-valuemax={p.total}><div style={{ width: `${(p.done / p.total) * 100}%` }} /></div><small>{p.done}/{p.total}</small></div>}
        <ul>
          {list.map((x) => (
            <li key={x.id} className={x.done ? 'done' : ''}>
              <input type="checkbox" checked={x.done} onChange={() => updateTask(task.id, { subtasks: toggleSubtask(list, x.id) })} aria-label={`Done: ${x.title}`} />
              <span>{x.title}</span>
              <button className="icon-btn" onClick={() => updateTask(task.id, { subtasks: removeSubtask(list, x.id) })} aria-label={`Remove ${x.title}`} title="Remove">×</button>
            </li>
          ))}
        </ul>
        {list.length < SUBTASKS_MAX
          ? <form className="sub-add" onSubmit={(e) => { e.preventDefault(); add() }}><input value={item} maxLength={SUBTASK_TITLE_MAX} onChange={(e) => setItem(e.target.value)} placeholder="Add a sub-task and press Enter" aria-label="New sub-task" /></form>
          : <small className="hint">A task can have at most {SUBTASKS_MAX} sub-tasks.</small>}
      </div>
      <label className="notes">Notes
        <textarea value={notes} maxLength={NOTES_MAX} rows={3} onChange={(e) => setNotes(e.target.value)} onBlur={saveNotes} placeholder="Anything worth remembering about this task…" />
      </label>
    </div>
  )
}
