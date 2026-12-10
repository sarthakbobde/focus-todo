import { useEffect, useState } from 'react'
import { emitHit } from '../game/hitFx'
import { potion, species } from '../game/petTypes'
import { snapshot } from '../game/useGame'
import { DEFINITIONS } from '../game/achievements'
import { QUESTS } from '../game/balance'
import { QUEST_DEFS } from '../game/quests'
import { rewardedTasks } from '../game/taskSeries'
import { XP, analyzeSessions, comboMultiplier, levelInfo, xpAtLevel } from '../game/xp'
import { useStore } from '../store'

// Toasts for things that just happened ON THIS DEVICE: a finished session (with the XP it earned), a withered tree,
// a completed task, a level-up, an unlocked achievement. Data that merely arrives from sync never celebrates, because
// we only react to events whose end time is "now"; the snapshot is silently refreshed either way, so a reload or a
// sync cannot cause repeated announcements.
type Toast = { id: number; title: string; body: string; confetti: boolean }
const EMOJI = ['🍅', '✨', '🎉', '⭐', '🔥']
const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
const fresh = (ts: number) => Math.abs(Date.now() - ts) <= 15_000
let seq = 0

export function Celebration() {
  const [queue, setQueue] = useState<Toast[]>([])

  useEffect(() => {
    let prev = snapshot(useStore.getState())
    return useStore.subscribe((s, p) => {
      if (s.sessions === p.sessions && s.tasks === p.tasks) return
      const next = snapshot(s)
      const out: Toast[] = []
      let trigger = false

      const last = s.sessions[s.sessions.length - 1]
      if (s.sessions.length > p.sessions.length && last && !last.deleted && fresh(last.startedAt + last.durationMs)) {
        if ((last.status ?? 'completed') === 'completed') {
          trigger = true
          const startOfDay = new Date().setHours(0, 0, 0, 0)
          const today = s.sessions.filter((x) => !x.deleted && (x.status ?? 'completed') === 'completed' && x.startedAt >= startOfDay).length
          const gained = next.xp - prev.xp
          const chainLen = analyzeSessions(s.sessions).rows.find((r) => r.session.id === last.id)?.chain ?? 1
          const combo = chainLen > 1 ? ` · combo ×${comboMultiplier(chainLen).toFixed(1)}` : ''
          out.push({ id: ++seq, title: 'Session complete! 🎉', body: `${Math.round(last.durationMs / 60_000)} min focused · ${today} today${gained > 0 ? ` · +${gained} XP` : ''}${combo}`, confetti: true })
        } else {
          out.push({ id: ++seq, title: 'Your tree withered 🥀', body: 'Interrupted this time. The next one will grow.', confetti: false })
        }
      }
      const paid = new Set(rewardedTasks(s.tasks, s.settings.timeZone).map((t) => t.id)) // a repeat tick of the same chain today earns nothing, so no "+XP" toast
      const justDone = s.tasks.find((t) => paid.has(t.id) && t.completedAt && fresh(t.completedAt) && !p.tasks.some((x) => x.id === t.id && x.completed))
      if (justDone) { trigger = true; out.push({ id: ++seq, title: 'Task done ✅', body: `${justDone.title} · +${XP.taskDone} XP`, confetti: false }) }

      if (trigger) {
        if (next.level > prev.level) {
          const info = levelInfo(Math.max(next.xp, xpAtLevel(next.level)))
          out.push({ id: ++seq, title: `Level up! You are level ${next.level}`, body: info.title, confetti: true })
        }
        if (next.damage > prev.damage) emitHit(next.damage - prev.damage, next.defeated)
        if (next.defeated && !prev.defeated) out.push({ id: ++seq, title: `⚔️ ${next.enemy} defeated!`, body: 'Today\'s fight is won. Your loot arrives when the day ends.', confetti: true })
        for (const id of next.quests) if (!prev.quests.has(id)) {
          const q = QUEST_DEFS.find((x) => x.id === id)!
          out.push({ id: ++seq, title: 'Quest complete! 📜', body: `${q.emoji} ${q.title} · +${QUESTS.reward[q.tier].xp} XP`, confetti: false })
        }
        if (next.weekDone && !prev.weekDone) out.push({ id: ++seq, title: 'Weekly challenge won! 🏆', body: `+${QUESTS.weeklyReward.xp} XP and ${QUESTS.weeklyReward.gold} gold`, confetti: true })
        for (const [id, d] of next.drops) if (!prev.drops.has(id)) { // something dropped from the session you just finished
          const name = d.kind === 'egg' ? `${species(d.what)?.name ?? ''} egg` : d.kind === 'potion' ? `${potion(d.what)?.name ?? ''} potion` : 'pet treat'
          out.push({ id: ++seq, title: `${d.kind === 'egg' ? '🥚' : d.kind === 'potion' ? '🧪' : '🍎'} You found a ${name}!`, body: 'Open the Hero tab to hatch or feed your pets.', confetti: false })
        }
        for (const d of DEFINITIONS) if (next.earned.has(d.id) && !prev.earned.has(d.id)) {
          out.push({ id: ++seq, title: 'Achievement unlocked 🏆', body: `${d.emoji} ${d.title}: ${d.description}`, confetti: true })
        }
      }
      prev = next
      if (out.length) setQueue((q) => [...q, ...out])
    })
  }, [])

  const current = queue[0]
  useEffect(() => {
    if (!current) return
    const t = setTimeout(() => setQueue((q) => q.slice(1)), 4500) // show one at a time
    return () => clearTimeout(t)
  }, [current])

  if (!current) return null
  return (
    <div className="toast" role="status" key={current.id}>
      {current.confetti && !reducedMotion() && (
        <div className="confetti" aria-hidden="true">
          {Array.from({ length: 22 }, (_, i) => (
            <span key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 7) * 0.07}s`, animationDuration: `${1.4 + (i % 5) * 0.2}s` }}>{EMOJI[i % EMOJI.length]}</span>
          ))}
        </div>
      )}
      <b>{current.title}</b>
      <span>{current.body}</span>
    </div>
  )
}
