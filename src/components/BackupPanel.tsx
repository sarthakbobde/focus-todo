import { useEffect, useRef, useState } from 'react'
import { backupFilename, describeBackup, makeBackup, mergeBackup, parseBackup, type Backup } from '../backup'
import { protectStorage, storageProtected } from '../storage'
import { useStore } from '../store'

const SCHEMA = 5 // keep in step with `version` in store.ts persist()
const LAST_KEY = 'focus-todo-last-backup' // per device: when you last downloaded a backup
const readLast = () => { try { return Number(localStorage.getItem(LAST_KEY)) || 0 } catch { return 0 } }

const ago = (t: number) => {
  const days = Math.floor((Date.now() - t) / 86_400_000)
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`
}

/** Settings > Backup & restore: a JSON file you keep, a safe merge-restore, and a request that the browser never evicts your data. */
export function BackupPanel() {
  const [last, setLast] = useState(readLast)
  const [prot, setProt] = useState<boolean | null>(null)
  const [pending, setPending] = useState<{ backup: Backup; added: number; updated: number } | null>(null)
  const [msg, setMsg] = useState('')
  const file = useRef<HTMLInputElement>(null)
  useEffect(() => { void storageProtected().then(setProt) }, [])

  const download = () => {
    const s = useStore.getState()
    const b = makeBackup({ projects: s.projects, tasks: s.tasks, sessions: s.sessions, unlocks: s.unlocks, goals: s.goals, settings: s.settings, prefsUpdatedAt: s.prefsUpdatedAt }, SCHEMA)
    const url = URL.createObjectURL(new Blob([JSON.stringify(b, null, 1)], { type: 'application/json' }))
    const a = document.createElement('a'); a.href = url; a.download = backupFilename(); a.click(); setTimeout(() => URL.revokeObjectURL(url), 2000)
    try { localStorage.setItem(LAST_KEY, String(Date.now())) } catch { /* ignore */ }
    setLast(Date.now()); setMsg(`Saved ${backupFilename()}. Keep it somewhere outside this browser (cloud drive, USB stick).`)
  }

  const choose = async (f: File | undefined) => {
    if (!f) return
    setPending(null); setMsg('')
    const parsed = parseBackup(await f.text(), SCHEMA)
    if (!parsed.ok) { setMsg(parsed.error); return }
    const s = useStore.getState(), m = mergeBackup({ projects: s.projects, tasks: s.tasks, sessions: s.sessions, unlocks: s.unlocks, goals: s.goals, settings: s.settings, prefsUpdatedAt: s.prefsUpdatedAt }, parsed.backup)
    setPending({ backup: parsed.backup, added: m.added, updated: m.updated })
    if (file.current) file.current.value = '' // lets you pick the same file again
  }

  const confirm = () => {
    if (!pending) return
    const s = useStore.getState()
    const m = mergeBackup({ projects: s.projects, tasks: s.tasks, sessions: s.sessions, unlocks: s.unlocks, goals: s.goals, settings: s.settings, prefsUpdatedAt: s.prefsUpdatedAt }, pending.backup)
    s.applyRestore(m); setMsg(`Restored: ${m.added} added, ${m.updated} updated. Nothing newer on this device was overwritten.`); setPending(null)
  }

  const protect = async () => { const ok = await protectStorage(); setProt(ok); if (!ok) setMsg('The browser did not grant it. Keeping an up-to-date backup file is the safe fallback.') }

  return (
    <div className="panel" data-testid="backup-panel">
      <h3>Backup &amp; restore</h3>
      <p className="hint">Your data lives in this browser{' '}(and on the server if you are signed in). A backup file is a copy you control.</p>
      <p className="hint" data-testid="last-backup">{last ? <>Last backup: <b>{ago(last)}</b></> : <b>You have never made a backup.</b>}</p>
      <div className="setting-actions">
        <button className="primary" onClick={download} data-testid="backup-download">⬇ Download backup</button>
        <button onClick={() => file.current?.click()} data-testid="backup-restore">⬆ Restore from file…</button>
        <input ref={file} type="file" accept="application/json,.json" hidden data-testid="backup-file" onChange={(e) => void choose(e.target.files?.[0])} />
      </div>
      {pending && (
        <div className="refund-note" role="status" data-testid="restore-preview">
          <span>This backup has {describeBackup(pending.backup)}. Restoring will add <b>{pending.added}</b> and update <b>{pending.updated}</b> records here; anything newer on this device stays.</span>
          <button className="primary" onClick={confirm} data-testid="restore-confirm">Restore</button>
          <button onClick={() => setPending(null)}>Cancel</button>
        </div>
      )}
      {msg && <p className="shop-msg" role="status" data-testid="backup-msg">{msg}</p>}
      <p className="hint" data-testid="storage-state">
        Browser storage: {prot === null ? 'unknown' : prot ? <b>protected ✓ (the browser will not clear it when the disk is low)</b> : <b>not protected</b>}{' '}
        {prot === false && <button onClick={() => void protect()} data-testid="protect-storage">Protect my data</button>}
      </p>
    </div>
  )
}
