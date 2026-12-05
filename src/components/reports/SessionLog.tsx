import { useMemo, useState } from 'react'
import { MAX_MANUAL_MIN } from '../../sessions'
import { useStore } from '../../store'
import { fromLocalInput, toLocalInput } from '../../time'

const PAGE = 10
const when = (ts: number, tz: string) => new Date(ts).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: tz })

// Every session you have, newest first, with a way to fix mistakes (forgot to stop the timer) and to log time you worked without it.
// XP, streaks, the forest, the battle and the drops are all derived from sessions, so they follow these edits on their own.
export function SessionLog() {
  const sessions = useStore((s) => s.sessions), tasks = useStore((s) => s.tasks), tz = useStore((s) => s.settings.timeZone)
  const logSession = useStore((s) => s.logSession), editSession = useStore((s) => s.editSession), removeSession = useStore((s) => s.removeSession)
  const rows = useMemo(() => sessions.filter((x) => !x.deleted).sort((a, b) => b.startedAt - a.startedAt), [sessions])
  const taskOptions = useMemo(() => tasks.filter((t) => !t.deleted).sort((a, b) => +a.completed - +b.completed || a.title.localeCompare(b.title)), [tasks])
  const titleOf = (id: string | null) => (id ? tasks.find((t) => t.id === id && !t.deleted)?.title ?? 'Deleted task' : 'No task')

  const [shown, setShown] = useState(PAGE)
  const [adding, setAdding] = useState(false)
  const blank = () => ({ taskId: '', start: toLocalInput(Date.now() - 25 * 60_000, tz), minutes: '25' })
  const [form, setForm] = useState(blank)
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState(blank)
  const [confirm, setConfirm] = useState<string | null>(null)
  const [err, setErr] = useState('')

  const submit = () => {
    const bad = logSession({ taskId: form.taskId || null, startedAt: fromLocalInput(form.start, tz) as number, minutes: Number(form.minutes) })
    if (bad) { setErr(bad); return }
    setErr(''); setAdding(false); setForm(blank())
  }
  const startEdit = (id: string) => {
    const x = sessions.find((s) => s.id === id)!
    setDraft({ taskId: x.taskId ?? '', start: toLocalInput(x.startedAt, tz), minutes: String(Math.round(x.durationMs / 60_000)) }); setEditing(id); setErr(''); setConfirm(null)
  }
  const save = () => {
    const bad = editSession(editing!, { taskId: draft.taskId || null, startedAt: fromLocalInput(draft.start, tz) as number, minutes: Number(draft.minutes) })
    if (bad) { setErr(bad); return }
    setErr(''); setEditing(null)
  }

  const fields = (v: typeof form, set: (n: typeof form) => void) => (
    <div className="log-fields">
      <label>Task<select value={v.taskId} onChange={(e) => set({ ...v, taskId: e.target.value })}><option value="">No task</option>{taskOptions.map((t) => <option key={t.id} value={t.id}>{t.completed ? '✓ ' : ''}{t.title}</option>)}</select></label>
      <label>Started<input type="datetime-local" value={v.start} max={toLocalInput(Date.now(), tz)} onChange={(e) => set({ ...v, start: e.target.value })} /></label>
      <label>Minutes<input type="number" min={1} max={MAX_MANUAL_MIN} step={1} value={v.minutes} onChange={(e) => set({ ...v, minutes: e.target.value })} /></label>
    </div>
  )

  return (
    <div className="session-log" data-testid="session-log">
      <div className="log-head">
        <button onClick={() => { setAdding(!adding); setErr(''); setForm(blank()) }} aria-expanded={adding}>{adding ? 'Cancel' : '+ Log time manually'}</button>
        <span className="hint">{rows.length} session{rows.length === 1 ? '' : 's'}. Fixing one updates your XP, streak and battle too.</span>
      </div>
      {adding && (
        <div className="log-form panel-inner" data-testid="log-form">
          {fields(form, setForm)}
          <div className="log-actions"><button className="primary" onClick={submit}>Add session</button>{err && <span className="form-err" role="alert">{err}</span>}</div>
        </div>
      )}
      {rows.length === 0 ? <p className="empty">No sessions yet. Finish a focus session or log one by hand.</p> : (
        <ul className="log-list">
          {rows.slice(0, shown).map((x) => editing === x.id ? (
            <li key={x.id} className="log-row editing" data-session={x.id}>
              {fields(draft, setDraft)}
              <div className="log-actions"><button className="primary" onClick={save}>Save</button><button onClick={() => { setEditing(null); setErr('') }}>Cancel</button>{err && <span className="form-err" role="alert">{err}</span>}</div>
            </li>
          ) : (
            <li key={x.id} className={`log-row ${x.status === 'abandoned' ? 'abandoned' : ''}`} data-session={x.id}>
              <span className="log-when">{when(x.startedAt, tz)}</span>
              <span className="log-task">{titleOf(x.taskId)}{x.status === 'abandoned' && <em> · interrupted</em>}{x.id.startsWith('manual-') && <em> · logged by hand</em>}</span>
              <b className="log-min">{Math.round(x.durationMs / 60_000)} min</b>
              <span className="log-btns">
                {confirm === x.id
                  ? <><span className="hint">Delete?</span><button className="danger" onClick={() => { removeSession(x.id); setConfirm(null) }}>Yes</button><button onClick={() => setConfirm(null)}>No</button></>
                  : <><button onClick={() => startEdit(x.id)} aria-label={`Edit session from ${when(x.startedAt, tz)}`}>Edit</button><button onClick={() => { setConfirm(x.id); setEditing(null) }} aria-label={`Delete session from ${when(x.startedAt, tz)}`}>Delete</button></>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {rows.length > shown && <button className="link-btn" onClick={() => setShown(shown + 30)}>Show more ({rows.length - shown} older)</button>}
    </div>
  )
}
