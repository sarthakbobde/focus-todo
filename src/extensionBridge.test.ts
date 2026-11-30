import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LEASE_MS, RENEW_MS, startExtensionBridge } from './extensionBridge'
import { useStore } from './store'

const MIN = 60_000, T0 = Date.parse('2026-05-01T10:00:00Z')
let posted: { msg: any; origin: string }[]
const s = () => useStore.getState()
const untils = () => posted.map((p) => p.msg.until)

beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(T0); posted = []
  vi.stubGlobal('window', { postMessage: (msg: unknown, origin: string) => posted.push({ msg, origin }), location: { origin: 'https://app.test' } })
  s().resetData()
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('extension bridge', () => {
  it('stays silent while idle', () => {
    const stop = startExtensionBridge(); vi.advanceTimersByTime(5 * MIN)
    expect(posted).toHaveLength(0)
    stop()
  })

  it('announces a lease when focus starts, renews it, and clears it on pause', () => {
    const stop = startExtensionBridge()
    s().start()
    expect(posted).toHaveLength(1)
    expect(posted[0]).toMatchObject({ origin: 'https://app.test', msg: { source: 'focus-todo', type: 'focus', until: T0 + LEASE_MS } })
    vi.advanceTimersByTime(RENEW_MS)
    expect(untils().at(-1)).toBe(T0 + RENEW_MS + LEASE_MS) // lease extended
    s().pause()
    expect(untils().at(-1)).toBeNull()
    stop()
  })

  it('never outlives the countdown: the lease is capped at the session end', () => {
    s().updateSettings({ focusMin: 1 }) // 60 s session = exactly the lease length, then shorter
    const stop = startExtensionBridge(); s().start()
    vi.advanceTimersByTime(40_000)
    expect(untils().at(-1)).toBe(s().endsAt) // 20 s left: lease ends with the session, not 60 s later
    stop()
  })

  it('does not block during breaks', () => {
    const stop = startExtensionBridge()
    s().start(); s().complete() // finish a focus block -> short break (idle), then start the break
    posted.length = 0; s().start()
    expect(s().mode).toBe('short')
    expect(untils().at(-1) ?? null).toBeNull()
    expect(untils().every((u) => u === null)).toBe(true)
    stop()
  })

  it('blocks during a stopwatch run too (it has no end time, so only the renewing lease keeps it going)', () => {
    const stop = startExtensionBridge()
    s().setMode('stopwatch'); s().start()
    expect(untils().at(-1)).toBe(T0 + LEASE_MS)
    stop()
  })

  it('stops renewing when stopped (tab closed): the lease then lapses by itself', () => {
    const stop = startExtensionBridge(); s().start()
    const n = posted.length; stop()
    vi.advanceTimersByTime(10 * MIN)
    expect(posted).toHaveLength(n)
  })
})
