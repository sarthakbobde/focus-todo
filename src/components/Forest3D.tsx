import { useEffect, useMemo, useRef, useState } from 'react'
import { prettyDay } from '../game/format'
import { treeFor } from '../game/forest'
import { speciesById } from '../game/species'
import { MAX_TREES, forestRadius, layoutForest, recentTrees, type Placed, type TreeInfo } from '../game/forest3d/layout'
import { floraCount, scatterFlora } from '../game/forest3d/flora'
import type { ForestScene } from '../game/forest3d/scene'
import { sessionDay } from '../reports/compute'
import { treeGlyph, treeSetAt, treeSetSince } from '../game/trees'
import { useGame } from '../game/useGame'
import { useStore } from '../store'
import { daylightAt, hourIn } from '../game/forest3d/daylight'

// Hosts the 3D scene. three.js (~0.5 MB) is imported on first render of this component, never earlier, so the rest of
// the app does not pay for it. If WebGL is unavailable we tell the parent, which shows the emoji forest instead.
export function Forest3D({ onUnsupported }: { onUnsupported: () => void }) {
  const sessions = useStore((s) => s.sessions), tasks = useStore((s) => s.tasks), tz = useStore((s) => s.settings.timeZone)
  const g = useGame()
  // the forest follows the clock (in your time zone): checked every 5 minutes, and it blends smoothly between times of day
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 5 * 60_000); return () => clearInterval(id) }, [])
  const light = useMemo(() => daylightAt(hourIn(tz, now)), [tz, now]), night = light.phase === 'night'
  const setKey = g.equipped.trees, log = useStore((s) => s.settings.treeSetLog)
  const since = useStore((s) => treeSetSince(setKey, s.unlocks))

  const wrapRef = useRef<HTMLDivElement>(null), canvasRef = useRef<HTMLCanvasElement>(null), sceneRef = useRef<ForestScene | null>(null)
  const seenIds = useRef<Set<string> | null>(null)
  const [ready, setReady] = useState(false)
  const [auto, setAuto] = useState(true)
  const [tip, setTip] = useState<{ t: Placed; x: number; y: number } | null>(null)

  // Every focus session is a tree; the newest MAX_TREES are drawn, oldest at the centre.
  const { placed, plants, total } = useMemo(() => {
    const titles = new Map(tasks.map((t) => [t.id, t.title]))
    const all: TreeInfo[] = sessions.filter((s) => !s.deleted).map((s) => {
      const set = treeSetAt(setKey, log, s.startedAt, since), tr = treeFor(s, set)
      return { set, id: s.id, kind: tr.kind, species: tr.species, minutes: tr.minutes, startedAt: s.startedAt, day: sessionDay(s, tz), title: (s.taskId && titles.get(s.taskId)) || '' }
    })
    const shown = layoutForest(recentTrees(all, MAX_TREES))
    return { placed: shown, plants: scatterFlora(shown, forestRadius(shown.length), floraCount(g.level.level)), total: all.length }
  }, [sessions, tasks, tz, setKey, log, since, g.level.level])

  // create the scene once
  useEffect(() => {
    let disposed = false
    const canvas = canvasRef.current!
    void import('../game/forest3d/scene').then(({ createForestScene }) => {
      if (disposed) return
      const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
      const sc = createForestScene(canvas, { reducedMotion: reduced })
      if (!sc) { onUnsupported(); return }
      sc.onHover((t, x, y) => setTip(t ? { t, x, y } : null))
      sceneRef.current = sc; setReady(true)
    }).catch(() => { if (!disposed) onUnsupported() })
    return () => { disposed = true; sceneRef.current?.dispose(); sceneRef.current = null }
  }, [onUnsupported])

  // feed it data and style
  useEffect(() => {
    const sc = sceneRef.current
    if (!sc || !ready) return
    sc.update({ trees: placed, plants, light, setKey })
    // a tree that has JUST finished grows in; trees that merely appear (page load, sync) do not animate
    const ids = new Set(placed.map((p) => p.id))
    if (seenIds.current) {
      const fresh = placed.find((p) => !seenIds.current!.has(p.id) && Math.abs(Date.now() - (p.startedAt + p.minutes * 60_000)) < 30_000)
      if (fresh) sc.grow(fresh.id)
    }
    seenIds.current = ids
  }, [placed, plants, light, setKey, ready])

  // lightweight read-out of what the scene is drawing (used by the browser test, and handy for debugging)
  useEffect(() => {
    if (!ready) return
    const id = setInterval(() => {
      const st = sceneRef.current?.stats(), c = canvasRef.current
      if (st && c) { c.dataset.night = String(night); c.dataset.phase = light.phase; c.dataset.set = setKey; c.dataset.trees = String(st.trees); c.dataset.plants = String(st.plants); c.dataset.triangles = String(st.triangles); c.dataset.drawCalls = String(st.drawCalls); c.dataset.azimuth = String(st.azimuth) }
    }, 300)
    return () => clearInterval(id)
  }, [ready, night, light.phase, setKey])

  const tipBox = tip && wrapRef.current ? wrapRef.current.getBoundingClientRect() : null
  const tipSet = tip?.t.set ?? setKey
  const glyph = tip ? { emoji: treeGlyph(tip.t.kind, tipSet).emoji, label: tipSet === 'default' ? (speciesById(tip.t.species)?.name ?? treeGlyph(tip.t.kind, tipSet).label) : treeGlyph(tip.t.kind, tipSet).label } : null

  return (
    <div className="forest3d" ref={wrapRef}>
      <canvas ref={canvasRef} className="forest3d-canvas" aria-label={`3D forest with ${placed.length} trees. Drag to rotate, scroll to zoom.`} role="img" />
      {!ready && <div className="forest3d-loading">Growing your forest…</div>}
      <div className="forest3d-tools">
        <button onClick={() => sceneRef.current?.resetView()} title="Back to the starting view">Reset view</button>
        <label className="forest3d-auto"><input type="checkbox" checked={auto} onChange={(e) => { setAuto(e.target.checked); sceneRef.current?.setAutoRotate(e.target.checked) }} /> Rotate</label>
      </div>
      {tip && tipBox && glyph && (
        <div className="forest3d-tip" role="status" style={{ left: Math.min(tip.x - tipBox.left + 14, tipBox.width - 190), top: Math.max(8, tip.y - tipBox.top - 54) }}>
          <b>{glyph.emoji} {glyph.label}</b>
          <span>{tip.t.minutes} min · {prettyDay(tip.t.day, g.today)}</span>
          {tip.t.title && <span className="tip-task">{tip.t.title}</span>}
        </div>
      )}
      <p className="hint forest3d-note">
        Drag to rotate, scroll to zoom, hover a tree. <b>{placed.length}</b> trees{total > placed.length ? ` (the newest ${placed.length} of ${total})` : ''} and <b>{plants.length}</b> plants: your oldest tree is at the centre and the forest grows outward. More levels, more plants.
      </p>
    </div>
  )
}
