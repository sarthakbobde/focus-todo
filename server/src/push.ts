import { z } from 'zod'
import type { Repo, PushSub } from './repo.js'

// Sends one notification. Throw an error with statusCode 404/410 when the browser says the subscription is gone.
export type PushSender = (sub: PushSub, payload: { title: string; body: string }) => Promise<void>

// The server POSTs to whatever endpoint a client registers. Accepting arbitrary URLs would let any user make the
// server call internal addresses (SSRF: cloud metadata, databases, admin panels). Real browsers only ever hand out
// endpoints on their vendor's push service, so we require https AND a known push-service host.
const PUSH_HOSTS = ['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'push.services.mozilla.com', 'notify.windows.com', 'push.apple.com']
export function endpointAllowed(raw: string, extraHosts: string[] = []): boolean {
  let u: URL
  try { u = new URL(raw) } catch { return false }
  if (u.protocol !== 'https:' || u.username || u.password) return false
  return [...PUSH_HOSTS, ...extraHosts].some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`))
}

export const subscribeSchema = z.object({
  endpoint: z.string().url().max(2048),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
})
export const scheduleSchema = z.object({
  fireAt: z.number().int(),
  title: z.string().min(1).max(100),
  body: z.string().max(200).default(''),
})

export const MAX_SUBS_PER_USER = 10
export const MAX_SCHEDULE_AHEAD_MS = 24 * 3600_000 // a timer is minutes long; a far-future job is abuse or a bug

// One scheduler tick: deliver everything that is due. Returns how many notifications were sent.
export async function deliverDuePush(repo: Repo, send: PushSender, now = Date.now(), log?: { warn: (o: unknown, m: string) => void }) {
  let sent = 0
  for (const job of await repo.claimDuePush(now, 100)) {
    const subs = await repo.listPushSubs(job.userId)
    await Promise.all(subs.map(async (sub) => {
      try { await send(sub, { title: job.title, body: job.body }); sent++ } catch (e) {
        const code = (e as { statusCode?: number }).statusCode
        if (code === 404 || code === 410) await repo.deletePushSub(sub.endpoint) // browser unsubscribed: stop trying
        else log?.warn({ err: String(e), code }, 'push delivery failed') // transient: lost, by design (at-most-once)
      }
    }))
  }
  return sent
}
