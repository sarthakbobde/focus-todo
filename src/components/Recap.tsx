import { useEffect, useMemo, useRef, useState } from 'react'
import { fmtMinutes, weeklyRecap } from '../game/records'
import { emojiFor } from '../game/unlocks'
import { useGame } from '../game/useGame'
import { useStore } from '../store'
import { useTheme } from '../theme'
import { drawRecapCard, rangeLabel } from './recapCard'
import { Icon } from './icons'

export function Recap() {
  const sessions = useStore((s) => s.sessions), tasks = useStore((s) => s.tasks), projects = useStore((s) => s.projects)
  const goal = useStore((s) => s.goals.find((x) => x.id === 'daily' && !x.deleted))
  const settings = useStore((s) => s.settings)
  const unlocks = useStore((s) => s.unlocks)
  const g = useGame()
  useTheme() // re-draw when the theme changes, since the accent colour is read from the live CSS
  const [weeksAgo, setWeeksAgo] = useState<0 | 1>(0)
  const [note, setNote] = useState('')
  const canvasRef = useRef<HTMLCanvasElement>(null)

  const recap = useMemo(() => weeklyRecap({ sessions, tasks, projects }, settings.timeZone, goal, g.today, weeksAgo), [sessions, tasks, projects, settings.timeZone, goal, g.today, weeksAgo])
  const levelLabel = `Lv ${g.level.level} · ${g.level.title}`

  useEffect(() => {
    const el = canvasRef.current
    if (!el) return
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--focus').trim()
    drawRecapCard(el, recap, { accent, levelLabel, emoji: (k) => emojiFor(k, settings, unlocks) })
  })

  const blob = () => new Promise<Blob | null>((resolve) => canvasRef.current?.toBlob(resolve, 'image/png'))
  const fileName = `focus-todo-week-${recap.from}.png`
  const download = async () => {
    const b = await blob()
    if (!b) return setNote('Could not create the image.')
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = fileName; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
    setNote(`Saved ${fileName}`)
  }
  const canShare = typeof navigator !== 'undefined' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [new File([], 'x.png', { type: 'image/png' })] })
  const share = async () => {
    const b = await blob()
    if (!b) return
    try { await navigator.share({ files: [new File([b], fileName, { type: 'image/png' })], title: 'My focus week', text: recap.headline }) }
    catch (e) { if ((e as Error).name !== 'AbortError') setNote('Sharing is not available here; use Download instead.') }
  }

  return (
    <div className="panel recap">
      <div className="forest-head">
        <h3>Weekly recap</h3>
        <div className="seg" role="tablist" aria-label="Week">
          <button role="tab" aria-selected={weeksAgo === 0} className={weeksAgo === 0 ? 'on' : ''} onClick={() => setWeeksAgo(0)}>This week</button>
          <button role="tab" aria-selected={weeksAgo === 1} className={weeksAgo === 1 ? 'on' : ''} onClick={() => setWeeksAgo(1)}>Last week</button>
        </div>
      </div>
      <p className="recap-headline"><b>{rangeLabel(recap)}</b> · {recap.headline}</p>
      <canvas ref={canvasRef} className="recap-canvas" role="img" aria-label={`Weekly recap card: ${recap.headline}`} />
      <ul className="recap-stats">
        <li><b>{fmtMinutes(recap.minutes)}</b> focused</li>
        <li><b>{recap.sessions}</b> sessions</li>
        <li><b>{recap.tasksDone}</b> tasks</li>
        <li><b>+{recap.xp}</b> XP</li>
        {recap.topProject && <li>Top project <b>{recap.topProject.name}</b></li>}
        {recap.interrupted > 0 && <li><b>{recap.interrupted}</b> withered</li>}
      </ul>
      <div className="recap-actions">
        <button className="primary" onClick={download}><Icon name="download" size={16} /> Download image</button>
        {canShare && <button onClick={share}>Share</button>}
        {note && <span className="hint" role="status">{note}</span>}
      </div>
    </div>
  )
}
