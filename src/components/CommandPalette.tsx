import { useEffect, useMemo, useRef, useState } from 'react'
import { buildItems, rank, type TabId } from '../palette'
import { effectiveTheme, setTheme } from '../theme'
import { useStore } from '../store'
import { useUi } from '../ui'

// Ctrl+K (or Cmd+K): search tasks, projects and actions, and run one with the keyboard.
export function CommandPalette({ open, setOpen, go }: { open: boolean; setOpen: (o: boolean) => void; go: (tab: TabId) => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen(!open) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, setOpen])
  // The dialog only exists while open, so every opening starts with an empty search and a fresh selection.
  return open ? <PaletteDialog setOpen={setOpen} go={go} /> : null
}

function PaletteDialog({ setOpen, go }: { setOpen: (o: boolean) => void; go: (tab: TabId) => void }) {
  const [query, setQuery] = useState(''), [cursor, setCursor] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const [returnTo] = useState(() => document.activeElement as HTMLElement | null) // read during render, before the input takes focus
  useEffect(() => () => { returnTo?.focus?.() }, [returnTo])
  const tasks = useStore((s) => s.tasks), projects = useStore((s) => s.projects), status = useStore((s) => s.status), mode = useStore((s) => s.mode)

  const items = useMemo(() => {
    const st = useStore.getState(), close = () => setOpen(false)
    const wrap = (fn: () => void) => () => { close(); fn() }
    const quickAdd = (draft: string) => { go('tasks'); useUi.getState().setDraft(draft); setTimeout(() => document.getElementById('quick-add')?.focus(), 30) }
    return buildItems({
      tasks, projects, timer: { status, mode }, theme: effectiveTheme(), go,
      act: {
        start: st.start, pause: st.pause, skip: st.skip, reset: st.reset, toggleTheme: () => setTheme(effectiveTheme() === 'dark' ? 'light' : 'dark'),
        focusTask: (id) => { st.setActiveTask(id); go('tasks') }, newTask: quickAdd, scrollTo: (id) => setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80),
      },
    }).map((i) => ({ ...i, run: wrap(i.run) }))
  }, [tasks, projects, status, mode, go, setOpen])
  const results = useMemo(() => rank(items, query), [items, query])

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setCursor((c) => (results.length ? (c + 1) % results.length : 0)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setCursor((c) => (results.length ? (c - 1 + results.length) % results.length : 0)) }
    else if (e.key === 'Enter') { e.preventDefault(); results[cursor]?.run() }
    else if (e.key === 'Escape') { e.preventDefault(); setOpen(false) }
    else if (e.key === 'Tab') e.preventDefault() // keep focus in the box: the list is driven by the arrow keys
  }

  return (
    <div className="palette-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false) }}>
      <div className="palette" role="dialog" aria-modal="true" aria-label="Command palette" data-testid="palette">
        <input ref={inputRef} autoFocus value={query} onChange={(e) => { setQuery(e.target.value); setCursor(0) }} onKeyDown={onKey} placeholder="Search tasks, projects and actions…" role="combobox" aria-expanded="true" aria-controls="palette-list"
          aria-activedescendant={results[cursor] ? `pal-${results[cursor].id}` : undefined} aria-autocomplete="list" autoComplete="off" spellCheck={false} />
        <ul id="palette-list" role="listbox" aria-label="Results">
          {results.map((r, i) => (
            <li key={r.id} id={`pal-${r.id}`} role="option" aria-selected={i === cursor} className={i === cursor ? 'on' : ''} onMouseMove={() => setCursor(i)} onMouseDown={(e) => { e.preventDefault(); r.run() }}>
              <span className="pal-label">{r.label}</span><span className="pal-group">{r.group}</span>
            </li>
          ))}
          {results.length === 0 && <li className="pal-empty" role="presentation">Nothing matches “{query}”.</li>}
        </ul>
        <div className="pal-foot"><kbd>↑</kbd><kbd>↓</kbd> move · <kbd>Enter</kbd> run · <kbd>Esc</kbd> close</div>
      </div>
    </div>
  )
}
