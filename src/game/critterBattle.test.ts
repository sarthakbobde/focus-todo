import { describe, expect, it } from 'vitest'
import { act, activeOf, foeMove, startBattle, winner, WILD_HIT, type BattleState } from './critterBattle'
import { MOVES } from './critters'
import { TRAINERS, critterGold, fighterOf, myTeam, trainerGold, trainerState, trainerTeam } from './trainers'

const strongest = (s: BattleState) => [...activeOf(s.me).moves].sort((a, b) => MOVES[b].power - MOVES[a].power)[0]
/** Play a whole battle with a simple plan: always the strongest move, switch to the next critter when one faints. */
function playOut(s: BattleState, max = 200) {
  for (let i = 0; i < max && !winner(s); i++) {
    const next = s.needSwitch ? { switchTo: s.me.team.findIndex((f, k) => f.hp > 0 && k !== s.me.active) } : { move: strongest(s) }
    s = act(s, next).state
  }
  return s
}

describe('critter battle engine', () => {
  it('is deterministic and does not change the state it was given', () => {
    const a = startBattle('t1', [fighterOf('cinder', 12)], [fighterOf('sprout', 10)])
    const before = JSON.stringify(a)
    const r1 = act(a, { move: 'embernip' }), r2 = act(a, { move: 'embernip' })
    expect(JSON.stringify(a)).toBe(before)
    expect(r1).toEqual(r2)
    expect(r1.events[0]).toEqual({ kind: 'use', who: 'me', move: 'embernip' })
  })
  it('refuses moves the critter does not know and switches to fainted critters', () => {
    const a = startBattle('t2', [fighterOf('cinder', 5), { ...fighterOf('puddle', 5), hp: 0 }], [fighterOf('sprout', 5)])
    expect(act(a, { move: 'blaze' }).events).toEqual([])
    expect(act(a, { switchTo: 1 }).events).toEqual([])
  })
  it('a strong team beats a weak one; the loser\'s critters come out one by one', () => {
    const s = playOut(startBattle('t3', [fighterOf('cinder', 30), fighterOf('puddle', 30)], [fighterOf('sprout', 6), fighterOf('moth', 6), fighterOf('chirp', 6)]))
    expect(winner(s)).toBe('me'); expect(s.foe.team.every((f) => f.hp === 0)).toBe(true)
  })
  it('when your critter faints you must switch, and the foe waits for it', () => {
    let s = startBattle('t4', [fighterOf('sprout', 3), fighterOf('puddle', 40)], [fighterOf('cinder', 40)])
    for (let i = 0; i < 30 && !s.needSwitch; i++) s = act(s, { move: activeOf(s.me).moves[0] }).state
    expect(s.needSwitch).toBe(true)
    expect(act(s, { move: 'pounce' }).events).toEqual([]) // must switch first
    const r = act(s, { switchTo: 1 }); expect(r.events).toEqual([{ kind: 'sendout', who: 'me', index: 1 }]); expect(r.state.turn).toBe(s.turn)
  })
  it('a wild critter with a floor never faints, so you can still catch it', () => {
    let s = startBattle('t5', [fighterOf('wyrm', 60)], [fighterOf('sprout', 3)], { foeBase: WILD_HIT, smart: false, floor: 1 })
    for (let i = 0; i < 8; i++) s = act(s, { move: strongest(s) }).state
    expect(activeOf(s.foe).hp).toBe(1); expect(winner(s)).toBe(null)
  })
  it('guard soaks a hit, weaken lowers the attack, heal tops up', () => {
    const s = startBattle('t6', [fighterOf('pebble', 24)], [fighterOf('cinder', 24)])
    const g = act(s, { move: 'shell' }); expect(g.events.some((e) => e.kind === 'guard')).toBe(true)
    const w = act(s, { move: 'stare' }); expect(w.state.foe.atk).toBeCloseTo(0.7)
    const hurt = { ...s, me: { ...s.me, team: [{ ...s.me.team[0], hp: 30, moves: ['wind', 'shell'] }] } }
    const h = act(hurt, { move: 'wind' }); expect(h.events.find((e) => e.kind === 'heal')).toMatchObject({ amount: 35 })
  })
  it('trainers pick moves that are good against your critter, wild ones only attack', () => {
    const s = startBattle('t7', [fighterOf('sprout', 20)], [fighterOf('cinder', 30)])
    expect(MOVES[foeMove(s).id].type === 'ember' || foeMove(s).power === 0 || foeMove(s).effect !== 'hit').toBe(true)
    const wild = startBattle('t8', [fighterOf('sprout', 20)], [fighterOf('cinder', 30)], { smart: false })
    for (let n = 0; n < 20; n++) expect(foeMove({ ...wild, turn: n }).power).toBeGreaterThan(0)
  })
})

describe('road trainers', () => {
  it('ten rivals, further along the road = stronger teams and bigger prizes', () => {
    expect(TRAINERS).toHaveLength(10)
    for (let i = 1; i < TRAINERS.length; i++) {
      expect(TRAINERS[i].at).toBeGreaterThan(TRAINERS[i - 1].at); expect(TRAINERS[i].prize).toBeGreaterThan(TRAINERS[i - 1].prize)
      expect(Math.max(...TRAINERS[i].team.map((x) => x[1]))).toBeGreaterThan(Math.max(...TRAINERS[i - 1].team.map((x) => x[1])))
    }
    for (const t of TRAINERS) expect(trainerTeam(t).every((f) => f.moves.length >= 2)).toBe(true)
  })
  it('a rival waits once you walked past, and pays once', () => {
    const sam = TRAINERS[0], none = new Set<string>()
    expect(trainerState(sam, 29, none)).toBe('ahead'); expect(trainerState(sam, 30, none)).toBe('waiting'); expect(trainerState(sam, 99, new Set(['sam']))).toBe('beaten')
    const rec = (id: string) => ({ id, cost: 0, updatedAt: 1 })
    expect(trainerGold([rec('trainer:sam'), rec('trainer:tia')])).toBe(200)
    expect(trainerGold([{ ...rec('trainer:sam'), deleted: true }])).toBe(0)
    expect(critterGold([rec('trainer:sam'), rec('gym:woods')])).toBe(380)
  })
  it('your team is the lead plus your two strongest', () => {
    const c = (id: string, level: number) => ({ id, level, caughtAt: 1 }) as never
    expect(myTeam([c('a', 5), c('b', 20), c('c', 9), c('d', 30)], c('a', 5)).map((x: { id: string }) => x.id)).toEqual(['a', 'd', 'b'])
  })
  it('a fair fight: a party a few levels above Sam beats Sam with a plain plan', () => {
    const s = playOut(startBattle('sam-test', [fighterOf('cinder', 7)], trainerTeam(TRAINERS[0])))
    expect(winner(s)).toBe('me')
  })
})

describe('the first rivals are fair for every starter', () => {
  // a plain "strongest move" bot with only its starter, at the level it has when it first reaches each rival
  it.each(['sprout', 'cinder', 'puddle'])('%s can beat Sam and Tia more often than not', async (fam) => {
    const { levelsFor } = await import('./critters')
    for (const t of TRAINERS.slice(0, 2)) {
      let wins = 0
      for (let k = 0; k < 20; k++) if (winner(playOut(startBattle(`fair${k}:${t.id}`, [fighterOf(fam, 5 + levelsFor(t.at))], trainerTeam(t)))) === 'me') wins++
      expect(wins).toBeGreaterThanOrEqual(11)
    }
  })
})
