import { describe, expect, it } from 'vitest'
import type { Session, Task } from '../types'
import { SEASON_NAMES, type SeasonId } from '../time'
import { battleReport } from './battle'
import { ENEMIES, enemyPixels } from './enemies'
import { GEAR } from './gear'
import { heroPixels } from './pixelHero'
import { CATALOG, DEFAULT_KEY, inSeason } from './unlocks'

const MIN = 60_000, TZ = 'UTC'
const SEASONS = Object.keys(SEASON_NAMES) as SeasonId[]

describe('seasonal enemies', () => {
  it('every enemy draws with every season hat, inside its canvas, and differently from the plain one', () => {
    for (const e of ENEMIES) {
      const plain = JSON.stringify(enemyPixels(e.id).rects)
      for (const s of SEASONS) {
        const px = enemyPixels(e.id, s)
        expect(px.rects.every((r) => r.x >= 0 && r.x + r.w <= px.w && r.y >= 0 && r.y + r.h <= px.h), `${e.id} ${s}`).toBe(true)
        expect(JSON.stringify(px.rects), `${e.id} ${s}`).not.toBe(plain)
      }
    }
  })
})

describe('seasonal gear', () => {
  const limited = GEAR.filter((i) => i.season)
  it('has one costume per season, only for sale in that season', () => {
    expect(limited.map((i) => i.season).sort()).toEqual([...SEASONS].sort())
    expect(limited.every((i) => i.category === 'costume' && i.cost > 0)).toBe(true)
    const winter = limited.find((i) => i.season === 'winter')!
    expect([inSeason(winter, '2026-12-05'), inSeason(winter, '2027-02-10'), inSeason(winter, '2026-07-01')]).toEqual([true, true, false])
    expect(inSeason(CATALOG.find((i) => i.id === 'costume-crown')!, '2026-07-01')).toBe(true) // ordinary items are always on sale
  })
  it('every costume has art on the hero', () => {
    const bare = JSON.stringify(heroPixels({ ...DEFAULT_KEY, costume: 'none' }).rects)
    for (const i of limited) expect(JSON.stringify(heroPixels({ ...DEFAULT_KEY, costume: i.key }).rects), i.key).not.toBe(bare)
  })
})

describe('battle replay', () => {
  const day = '2026-06-10', at = (h: number) => Date.parse(`${day}T${String(h).padStart(2, '0')}:00:00Z`)
  it('lists the blows in time order and they add up to the damage', () => {
    const sessions: Session[] = [14, 8, 11].map((h, i) => ({ id: `s${i}`, taskId: null, startedAt: at(h), durationMs: 25 * MIN, status: 'completed', updatedAt: 1 }))
    const tasks: Task[] = [{ id: 't', title: 't', projectId: 'inbox', estimate: 1, priority: 0, dueDate: null, completed: true, completedAt: at(9), createdAt: 0, updatedAt: 0 }]
    const b = battleReport({ sessions, tasks, projects: [] }, TZ, undefined, [], day).today
    expect(b.hits.length).toBe(4)
    expect(b.hits.map((h) => h.at)).toEqual([...b.hits.map((h) => h.at)].sort((x, y) => x - y))
    expect(b.hits.reduce((s, h) => s + h.damage, 0)).toBe(b.damage)
    expect(b.hits.filter((h) => h.kind === 'task').length).toBe(1)
  })
  it('a day with no work has no blows', () => expect(battleReport({ sessions: [], tasks: [], projects: [] }, TZ, undefined, [], day).today.hits).toEqual([]))
})
