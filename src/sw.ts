/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core'
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching'

declare const self: ServiceWorkerGlobalScope

self.skipWaiting()
clientsClaim()
cleanupOutdatedCaches()
precacheAndRoute(self.__WB_MANIFEST) // offline app shell, injected at build time

// A push from the server: "your timer just ended". Chrome requires every push to show a notification
// (otherwise it shows its own generic one), so we always show. The in-page notification uses the same
// `tag`, so when the app is open the two collapse into a single alert.
self.addEventListener('push', (event) => {
  let data: { title?: string; body?: string } = {}
  try { data = event.data?.json() ?? {} } catch { /* non-JSON payload: fall back to defaults */ }
  event.waitUntil(
    self.registration.showNotification(data.title || 'Focus Todo', {
      body: data.body || '', tag: 'timer', icon: '/icon.svg', data: { url: '/' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    if (wins.length) await wins[0].focus() // bring the existing tab forward instead of opening a second copy
    else await self.clients.openWindow('/')
  })())
})
