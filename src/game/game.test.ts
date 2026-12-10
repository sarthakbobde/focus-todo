import { describe, expect, it } from 'vitest'
import { streaks } from '../reports/compute'
import type { Data } from '../reports/compute'
import type { Goal, Session, Task } from '../types'
import { DEFINITIONS, computeAchievements } from './achievements'
import { forestByDay, forestStats, growthEmoji, treeFor } from './forest'
import { streakStats } from './streak'
import { XP, analyzeSessions, comboMultiplier, computeXp, currentCombo, levelForXp, levelInfo, titleForLevel, xpAtLevel } from './xp'

const TZ = 'UTC', MIN = 60_000
const at = (iso: string) => Date.parse(iso)
let n = 0
const ses = (iso: string, o: Partial<Session> = {}): Session => ({ id: `s${n++}`, taskId: null, startedAt: at(iso), durationMs: 25 * MIN, status: 'completed', updatedAt: 0, ...o })
const task = (id: string, o: Partial<Task> = {}): Task => ({ id, title: id, projectId: 'inbox', estimate: 2, priority: 0, dueDate: null, completed: false, completedAt: null, createdAt: 0, updatedAt: 0, ...o })
const data = (sessions: Session[], tasks: Task[] = []): Data => ({ sessions, tasks, projects: [{ id: 'inbox', name: 'Inbox', updatedAt: 0 }] })
const goal = (target: number, metric: Goal['metric'] = 'pomodoros'): Goal => ({ id: 'daily', metric, target, updatedAt: 0 })
const xp = (d: Data, g?: Goal, today = '2026-05-20') => computeXp(d, TZ, g, today)

// a run of back-to-back sessions starting at `iso`, each 25 min with a 5 min break
const chain = (iso: string, count: number) => Array.from({ length: count }, (_, i) => ses(new Date(at(iso) + i * 30 * MIN).toISOString()))
// sessions spread a day apart, so no combo applies
const spread = (count: number, start = '2026-01-01T10:00:00Z') => Array.from({ length: count }, (_, i) => ses(new Date(at(start) + i * 86_400_000).toISOString()))

describe('xp', () => {
  it('one 25 minute session is 25 xp', () => expect(xp(data([ses('2026-05-11T09:00:00Z')])).total).toBe(25))

  it('back-to-back sessions build a combo: +10% each', () => {
    const r = xp(data(chain('2026-05-11T09:00:00Z', 3))) // 25 + 27.5 + 30
    expect(r.total).toBe(83); expect(r.longestChain).toBe(3)
  })
  it('a gap over 30 minutes resets the combo', () => {
    expect(xp(data([ses('2026-05-11T09:00:00Z'), ses('2026-05-11T10:30:00Z')])).total).toBe(50) // no bonus
    expect(analyzeSessions([ses('2026-05-11T09:00:00Z'), ses('2026-05-11T10:30:00Z')]).longestChain).toBe(1)
  })
  it('the combo is capped at +50%', () => {
    const { rows } = analyzeSessions(chain('2026-05-11T09:00:00Z', 9))
    expect(rows[5].xp).toBeCloseTo(25 * 1.5); expect(rows[8].xp).toBeCloseTo(25 * 1.5)
  })
  it('an abandoned session earns nothing and breaks the combo', () => {
    const d = [ses('2026-05-11T09:00:00Z'), ses('2026-05-11T09:30:00Z', { status: 'abandoned', durationMs: 10 * MIN }), ses('2026-05-11T09:45:00Z')]
    const r = analyzeSessions(d)
    expect(r.rows.map((x) => x.chain)).toEqual([1, 1]); expect(Math.round(r.rows.reduce((a, x) => a + x.xp, 0))).toBe(50)
    expect(r.longestRun).toBe(1)
  })
  it('a forgotten stopwatch cannot mint unlimited xp', () => expect(xp(data([ses('2026-05-11T09:00:00Z', { durationMs: 10 * 60 * MIN })])).total).toBe(120))
  it('completed tasks give 20 xp each; deleted ones do not', () => {
    const t = [task('a', { completed: true }), task('b', { completed: true }), task('c', { completed: true, deleted: true }), task('d')]
    expect(xp(data([], t)).total).toBe(40)
  })
  it('a day that meets the goal is worth 50 xp', () => {
    const d = data([ses('2026-05-11T09:00:00Z'), ses('2026-05-11T15:00:00Z'), ses('2026-05-12T09:00:00Z')])
    expect(xp(d, goal(2)).goals).toBe(50) // only the 11th reached 2 sessions
    expect(xp(d).goals).toBe(0) // no goal set
  })
  it('ignores deleted sessions and does not depend on input order', () => {
    const a = ses('2026-05-11T09:00:00Z'), b = ses('2026-05-11T09:30:00Z'), c = ses('2026-05-11T10:00:00Z', { deleted: true })
    expect(xp(data([b, c, a])).total).toBe(xp(data([a, b])).total)
    expect(xp(data([a, b])).total).toBe(Math.round(25 + 27.5))
  })
})

describe('levels', () => {
  it('thresholds follow 50·L·(L-1)', () => {
    expect([xpAtLevel(1), xpAtLevel(2), xpAtLevel(3), xpAtLevel(5), xpAtLevel(10)]).toEqual([0, 100, 300, 1000, 4500])
    for (const [x, l] of [[0, 1], [99, 1], [100, 2], [299, 2], [300, 3], [999, 4], [1000, 5], [4499, 9], [4500, 10]] as const) expect(levelForXp(x), `xp ${x}`).toBe(l)
  })
  it('xp and level agree for every level (no off-by-one at any boundary)', () => {
    for (let l = 1; l <= 60; l++) { expect(levelForXp(xpAtLevel(l))).toBe(l); expect(levelForXp(xpAtLevel(l + 1) - 1)).toBe(l) }
  })
  it('titles', () => { expect([1, 2, 3, 7, 8, 31, 80].map(titleForLevel)).toEqual(['Seedling', 'Seedling', 'Sprout', 'Sapling', 'Grower', 'Zen Master', 'Zen Master']) })
  it('progress within a level', () => {
    const i = levelInfo(200) // level 2 spans 100..300
    expect(i).toMatchObject({ level: 2, into: 100, span: 200, toNext: 100, progress: 0.5 })
  })
  it('negative or zero xp is level 1', () => expect(levelInfo(-5).level).toBe(1))
})

describe('streak freeze', () => {
  // 2026-05-11 is a Monday
  const days = (...d: string[]) => data(d.map((x) => ses(`2026-05-${x}T10:00:00Z`)))
  const s = (d: Data, today: string, g?: Goal) => streakStats(d, TZ, `2026-05-${today}`, g)

  it('consecutive days are a plain streak (and match the old calculation)', () => {
    const d = days('11', '12', '13', '14')
    expect(s(d, '14')).toMatchObject({ current: 4, longest: 4, frozenDays: [] })
    expect(s(d, '14').current).toBe(streaks(d, TZ, '2026-05-14').current)
  })
  it('forgives one missed day per week and does not count it', () => {
    const r = s(days('11', '12', '14'), '14') // Wed 13th missed
    expect(r).toMatchObject({ current: 3, longest: 3, frozenDays: ['2026-05-13'] })
  })
  it('a second miss in the same week breaks the streak', () => {
    const r = s(days('11', '14'), '14') // Tue and Wed missed
    expect(r.frozenDays).toEqual(['2026-05-12']); expect(r.current).toBe(1); expect(r.longest).toBe(1)
  })
  it('never forgives two days in a row, even across a week boundary', () => {
    const r = s(days('16', '19'), '19') // Sat ok, Sun missed (forgiven), Mon missed (new week, but consecutive) -> broken, Tue ok
    expect(r.frozenDays).toEqual(['2026-05-17']); expect(r.current).toBe(1)
  })
  it('a different week gets its own freeze', () => {
    // Mon 11 ... Sun 17 is week 1, Mon 18 ... is week 2. One miss in each: Tue 12 and Tue 19.
    const r = s(days('11', '13', '14', '15', '16', '17', '18', '20'), '20')
    expect(r.frozenDays).toEqual(['2026-05-12', '2026-05-19']); expect(r.current).toBe(8)
  })
  it('today in progress neither extends nor breaks the streak', () => {
    const r = s(days('11', '12'), '13')
    expect(r).toMatchObject({ current: 2, todayDone: false })
    expect(s(days('11', '12', '13'), '13')).toMatchObject({ current: 3, todayDone: true })
  })
  it('a freeze can only protect an existing streak, never start one', () => {
    expect(s(days('14'), '14').frozenDays).toEqual([]) // nothing before the 14th to protect
    expect(s(days('11'), '14')).toMatchObject({ current: 0, frozenDays: ['2026-05-12'], longest: 1 }) // 12 forgiven, 13 missed -> broken
  })
  it('knows whether this week still has its freeze', () => {
    expect(s(days('11', '13'), '13').freezeAvailable).toBe(false) // used on Tue 12th
    expect(s(days('11', '12', '13'), '13').freezeAvailable).toBe(true)
    expect(s(days('11', '13', '18'), '18').freezeAvailable).toBe(true) // new week
  })
  it('honours the daily goal', () => {
    const d = data([ses('2026-05-11T09:00:00Z'), ses('2026-05-11T15:00:00Z'), ses('2026-05-12T09:00:00Z'), ses('2026-05-13T09:00:00Z'), ses('2026-05-13T15:00:00Z')])
    const r = s(d, '13', goal(2)) // 12th had only one session: forgiven
    expect(r).toMatchObject({ current: 2, frozenDays: ['2026-05-12'] })
  })
  it('empty history', () => expect(s(data([]), '13')).toMatchObject({ current: 0, longest: 0, freezeAvailable: true, todayDone: false }))
})

describe('forest', () => {
  const m = (min: number, o: Partial<Session> = {}) => treeFor(ses('2026-05-11T09:00:00Z', { durationMs: min * MIN, ...o }))
  it('species follow session length', () => {
    expect([14, 15, 29, 30, 59, 60].map((x) => m(x).kind)).toEqual(['sprout', 'pine', 'pine', 'oak', 'oak', 'palm'])
  })
  it('an abandoned session withers, whatever its length', () => {
    expect(m(50, { status: 'abandoned' })).toMatchObject({ kind: 'withered', emoji: '🥀' })
  })
  it('groups by local day, newest first, in time order within a day, and skips deleted sessions', () => {
    const d = data([ses('2026-05-12T14:00:00Z'), ses('2026-05-12T09:00:00Z'), ses('2026-05-10T09:00:00Z'), ses('2026-05-12T11:00:00Z', { deleted: true })])
    const f = forestByDay(d, TZ, '2026-05-13')
    expect(f.map((x) => x.day)).toEqual(['2026-05-12', '2026-05-10'])
    expect(f[0].trees).toHaveLength(2)
  })
  it('only draws the requested window', () => {
    const d = data([ses('2026-04-01T09:00:00Z'), ses('2026-05-12T09:00:00Z')])
    expect(forestByDay(d, TZ, '2026-05-13', 14).map((x) => x.day)).toEqual(['2026-05-12'])
  })
  it('uses the user\'s time zone for the day', () => {
    const d = data([ses('2026-05-12T22:30:00Z')])
    expect(forestByDay(d, 'Asia/Kolkata', '2026-05-13')[0].day).toBe('2026-05-13')
  })
  it('forest health is the share of sessions that were finished', () => {
    const d = data([ses('2026-05-11T09:00:00Z'), ses('2026-05-11T10:00:00Z'), ses('2026-05-11T11:00:00Z'), ses('2026-05-11T12:00:00Z', { status: 'abandoned' })])
    expect(forestStats(d)).toEqual({ grown: 3, withered: 1, health: 0.75 })
    expect(forestStats(data([])).health).toBeNull()
  })
  it('growth stages', () => expect([0, 0.2, 0.34, 0.66, 0.67, 1].map((p) => growthEmoji(p))).toEqual(['🌱', '🌱', '🌿', '🌿', '🌲', '🌲']))
})

describe('achievements', () => {
  const get = (d: Data, id: string, g?: Goal, today = '2026-06-30') => computeAchievements(d, TZ, g, today).find((a) => a.id === id)!
  const earned = (d: Data, id: string, g?: Goal) => get(d, id, g).earned

  it('every definition has a unique id and a reachable target', () => {
    expect(new Set(DEFINITIONS.map((x) => x.id)).size).toBe(DEFINITIONS.length)
    expect(DEFINITIONS.every((x) => x.target > 0 && x.title && x.emoji)).toBe(true)
  })
  it('nothing is earned with no history', () => expect(computeAchievements(data([]), TZ, undefined, '2026-06-30').some((a) => a.earned)).toBe(false))

  it('session counts', () => {
    expect([earned(data(spread(1)), 'first'), earned(data([]), 'first')]).toEqual([true, false])
    expect([earned(data(spread(10)), 'sessions10'), earned(data(spread(9)), 'sessions10')]).toEqual([true, false])
    expect(get(data(spread(9)), 'sessions10')).toMatchObject({ value: 9, target: 10 }) // progress is exposed
  })
  it('focus hours', () => expect([earned(data(spread(24)), 'hours10'), earned(data(spread(23)), 'hours10')]).toEqual([true, false]))
  it('early bird and night owl use local time', () => {
    expect([earned(data([ses('2026-05-11T06:59:00Z')]), 'early'), earned(data([ses('2026-05-11T07:00:00Z')]), 'early')]).toEqual([true, false])
    expect([earned(data([ses('2026-05-11T22:00:00Z')]), 'night'), earned(data([ses('2026-05-11T21:59:00Z')]), 'night')]).toEqual([true, false])
    const d = data([ses('2026-05-11T18:00:00Z')]) // 23:30 in Kolkata
    expect(computeAchievements(d, 'Asia/Kolkata', undefined, '2026-06-30').find((a) => a.id === 'night')!.earned).toBe(true)
  })
  it('marathon needs 4 back to back, with no long gap', () => {
    expect([earned(data(chain('2026-05-11T09:00:00Z', 4)), 'marathon'), earned(data(chain('2026-05-11T09:00:00Z', 3)), 'marathon')]).toEqual([true, false])
    expect(earned(data([...chain('2026-05-11T09:00:00Z', 2), ...chain('2026-05-11T12:00:00Z', 2)]), 'marathon')).toBe(false)
  })
  it('unbroken: 10 finished in a row; one give-up resets the run', () => {
    expect(earned(data(spread(10)), 'unbroken')).toBe(true)
    const broken = [...spread(5), ses('2026-02-01T10:00:00Z', { status: 'abandoned' }), ...spread(5, '2026-03-01T10:00:00Z')]
    expect(get(data(broken), 'unbroken')).toMatchObject({ earned: false, value: 5 })
  })
  it('task milestones ignore deleted and unfinished tasks', () => {
    const ten = Array.from({ length: 10 }, (_, i) => task(`t${i}`, { completed: true }))
    expect(earned(data([], ten), 'tasks10')).toBe(true)
    expect(earned(data([], [...ten.slice(0, 9), task('x', { completed: true, deleted: true }), task('y')]), 'tasks10')).toBe(false)
  })
  it('good estimator: within one pomodoro of the estimate', () => {
    const mk = (actual: number, est: number, i: number) => ({ t: task(`e${i}`, { estimate: est, completed: true }), s: Array.from({ length: actual }, (_, k) => ses(`2026-0${1 + (i % 6)}-${10 + k}T${10 + Math.floor(i / 6)}:00:00Z`, { taskId: `e${i}` })) })
    const good = Array.from({ length: 10 }, (_, i) => mk([3, 2, 4][i % 3], 3, i))
    expect(earned(data(good.flatMap((x) => x.s), good.map((x) => x.t)), 'estimator')).toBe(true)
    const off = Array.from({ length: 10 }, (_, i) => mk(6, 3, i)) // far over every time
    expect(earned(data(off.flatMap((x) => x.s), off.map((x) => x.t)), 'estimator')).toBe(false)
  })
  it('goal getter needs a goal', () => {
    const d = data(Array.from({ length: 7 }, (_, i) => ses(`2026-05-${11 + i}T10:00:00Z`)))
    expect([earned(d, 'goal7', goal(1)), earned(d, 'goal7')]).toEqual([true, false])
  })
  it('weekend warrior: Saturday and Sunday together (Sun+Mon does not count)', () => {
    expect([earned(data([ses('2026-05-16T10:00:00Z'), ses('2026-05-17T10:00:00Z')]), 'weekend'), earned(data([ses('2026-05-17T10:00:00Z'), ses('2026-05-18T10:00:00Z')]), 'weekend')]).toEqual([true, false])
  })
  it('welcome back: a gap of 7+ days between active days', () => {
    expect([earned(data([ses('2026-05-01T10:00:00Z'), ses('2026-05-08T10:00:00Z')]), 'comeback'), earned(data([ses('2026-05-01T10:00:00Z'), ses('2026-05-07T10:00:00Z')]), 'comeback')]).toEqual([true, false])
  })
  it('streak achievements use the freeze-aware longest streak', () => {
    const d = data(['11', '12', '14'].map((x) => ses(`2026-05-${x}T10:00:00Z`))) // 13th forgiven
    expect([earned(d, 'streak3'), earned(d, 'streak7')]).toEqual([true, false])
  })
  it('level achievements', () => {
    expect(xp(data(spread(40))).total).toBe(1000) // 40 × 25, no combos
    // Levels count quest rewards too (derived bonus XP), so only the clear cases are pinned here.
    expect([earned(data(spread(40)), 'level5'), earned(data(spread(15)), 'level5'), earned(data(spread(40)), 'level10')]).toEqual([true, false, false])
  })
  it('XP constants stay what the docs promise', () => expect([XP.taskDone, XP.goalDay, XP.comboCap, XP.chainGapMs]).toEqual([20, 50, 1.5, 30 * MIN]))
})

describe('combo (what the timer shows)', () => {
  const END = at('2026-05-11T09:25:00Z') // a 25 min session starting 09:00 ends 09:25
  const one = [ses('2026-05-11T09:00:00Z')]

  it('multiplier: +10% per back-to-back session, capped at +50%', () => {
    expect([1, 2, 3, 5, 6, 20].map((c) => +comboMultiplier(c).toFixed(2))).toEqual([1, 1.1, 1.2, 1.4, 1.5, 1.5])
    expect(comboMultiplier(0)).toBe(1)
  })
  it('no sessions, or a lapsed gap, means no combo', () => {
    expect(currentCombo([], END).chain).toBe(0)
    expect(currentCombo(one, END + 31 * MIN).chain).toBe(0) // 31 minutes after it ended
    expect(currentCombo(one, END + 30 * MIN).chain).toBe(0) // exactly at the limit: lapsed
  })
  it('shows the chain, the multiplier of the NEXT session and the time left', () => {
    const c = currentCombo(one, END + 10 * MIN)
    expect(c.chain).toBe(1); expect(c.next).toBeCloseTo(1.1); expect(c.msLeft).toBe(20 * MIN)
    const three = currentCombo(chain('2026-05-11T09:00:00Z', 3), at('2026-05-11T10:35:00Z'))
    expect(three.chain).toBe(3); expect(three.next).toBeCloseTo(1.3)
  })
  it('giving up a session breaks the combo', () => {
    const d = [...one, ses('2026-05-11T09:30:00Z', { status: 'abandoned', durationMs: 10 * MIN })]
    expect(currentCombo(d, at('2026-05-11T09:41:00Z')).chain).toBe(0)
  })
  it('a running session counts as back-to-back if it STARTED within the gap, however long it then runs', () => {
    expect(currentCombo(one, END + 10 * MIN).chain).toBe(1) // started 10 min after the last ended
    // 25 minutes into that running session, `now` is far past the gap, but the start time is what matters
    expect(currentCombo(one, END + 10 * MIN).msLeft).toBeGreaterThan(0)
    expect(currentCombo(one, END + 25 * MIN + 10 * MIN).chain).toBe(0) // whereas wall-clock "now" would have lapsed
  })
  it('agrees with the XP the next session actually earns', () => {
    const before = chain('2026-05-11T09:00:00Z', 2)
    const next = currentCombo(before, at('2026-05-11T10:05:00Z')).next
    const after = [...before, ses('2026-05-11T10:05:00Z')]
    const last = analyzeSessions(after).rows.at(-1)!
    expect(last.xp).toBeCloseTo(25 * next)
  })
})
