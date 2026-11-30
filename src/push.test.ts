import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAuth } from './auth'
import { startPushScheduling, urlBase64ToUint8Array } from './push'
import { useStore } from './store'

const MIN = 60_000
const T0 = Date.parse('2026-05-01T10:00:00Z')
let calls: { url: string; method: string; body: any }[]
const s = () => useStore.getState()
const settle = () => vi.advanceTimersByTimeAsync(500) // debounce is 400 ms

beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(T0)
  calls = []
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    calls.push({ url: String(url).replace(/^https?:\/\/[^/]+/, ''), method: init.method ?? 'GET', body: init.body ? JSON.parse(String(init.body)) : undefined })
    return { ok: true, status: 204, json: async () => ({}) } as Response
  }))
  s().resetData()
  useAuth.setState({ token: 'tok', email: 'a@x.com', signedIn: true })
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('urlBase64ToUint8Array', () => {
  it('decodes URL-safe base64 with and without padding', () => {
    expect([...urlBase64ToUint8Array('AQID')]).toEqual([1, 2, 3])
    expect([...urlBase64ToUint8Array('-_8')]).toEqual([251, 255]) // '-' and '_' are '+' and '/'
    expect(urlBase64ToUint8Array('AQ').length).toBe(1) // padding restored
  })
})

describe('server-side notification schedule follows the timer', () => {
  it('schedules for the end time when a focus timer starts, and cancels on pause', async () => {
    const stop = startPushScheduling(async () => true); await settle()
    expect(calls).toHaveLength(0) // idle: nothing to schedule
    s().start(); await settle()
    expect(s().endsAt).toBe(Date.now() - 500 + 25 * MIN) // sanity: a 25 minute countdown from when we pressed start
    expect(calls).toEqual([{ url: '/push/schedule', method: 'PUT', body: { fireAt: s().endsAt, title: 'Focus session done!', body: 'Time for a break.' } }])
    s().pause(); await settle()
    expect(calls.at(-1)).toMatchObject({ url: '/push/schedule', method: 'DELETE' })
    stop()
  })

  it('uses the break wording during breaks and reschedules after a reset + restart', async () => {
    const stop = startPushScheduling(async () => true)
    s().skip(); s().start(); await settle() // skip focus -> short break
    expect(calls.at(-1)!.body.title).toBe('Break over!')
    s().reset(); await settle(); s().start(); await settle()
    expect(calls.filter((c) => c.method === 'PUT')).toHaveLength(2)
    stop()
  })

  it('does nothing for a stopwatch (it never ends by itself)', async () => {
    const stop = startPushScheduling(async () => true)
    s().setMode('stopwatch'); s().start(); await settle()
    expect(calls).toHaveLength(0)
    stop()
  })

  it('stays quiet when push is not enabled on this device', async () => {
    const stop = startPushScheduling(async () => false)
    s().start(); await settle()
    expect(calls).toHaveLength(0)
    stop()
  })

  it('does not spam the server on unrelated changes while a timer runs', async () => {
    const stop = startPushScheduling(async () => true)
    s().start(); await settle()
    s().addTask({ title: 'x', projectId: 'inbox', estimate: 1 }); s().setActiveTask(null); await settle()
    expect(calls.filter((c) => c.method === 'PUT')).toHaveLength(1)
    stop()
  })

  it('coalesces rapid start/pause/start into one request for the final state', async () => {
    const stop = startPushScheduling(async () => true)
    s().start(); s().pause(); s().start(); await settle()
    expect(calls.filter((c) => c.method === 'PUT')).toHaveLength(1)
    stop()
  })
})
