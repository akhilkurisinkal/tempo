/// <reference lib="webworker" />
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching'
import { registerRoute } from 'workbox-routing'
import { CacheFirst, NetworkFirst, StaleWhileRevalidate } from 'workbox-strategies'
import { ExpirationPlugin } from 'workbox-expiration'

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Array<unknown> }

self.skipWaiting()
self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

cleanupOutdatedCaches()
precacheAndRoute(self.__WB_MANIFEST)

registerRoute(
  ({ request }) => request.mode === 'navigate',
  new NetworkFirst({ cacheName: 'tempo-pages', networkTimeoutSeconds: 3 }),
)
registerRoute(
  ({ request }) => ['style', 'script', 'worker'].includes(request.destination),
  new StaleWhileRevalidate({ cacheName: 'tempo-assets' }),
)
registerRoute(
  ({ request }) => request.destination === 'image',
  new CacheFirst({
    cacheName: 'tempo-images',
    plugins: [new ExpirationPlugin({ maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 30 })],
  }),
)

self.addEventListener('sync', (rawEvent) => {
  const event = rawEvent as ExtendableEvent & { tag: string }
  if (event.tag === 'tempo-sync') event.waitUntil(flushQueueFromWorker())
})

self.addEventListener('periodicsync', (rawEvent) => {
  const event = rawEvent as ExtendableEvent & { tag: string }
  if (event.tag === 'tempo-periodic-sync') event.waitUntil(flushQueueFromWorker())
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
    const url = new URL(event.notification.data?.url ?? '/', self.location.origin).href
    const existing = clients[0] as WindowClient | undefined
    if (existing) return existing.navigate(url).then(() => existing.focus())
    return self.clients.openWindow(url)
  }))
})

self.addEventListener('push', (event) => {
  const payload = event.data?.json() as {
    title?: string
    body?: string
    tag?: string
    url?: string
  } | undefined
  event.waitUntil(self.registration.showNotification(payload?.title ?? 'Tempo reminder', {
    body: payload?.body ?? 'Your schedule has an upcoming event.',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: payload?.tag ?? 'tempo-push',
    data: { url: payload?.url ?? '/' },
  }))
})

const DB_NAME = 'tempo-shift-health'

function openTempoDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function readAll(db: IDBDatabase, store: string): Promise<Record<string, unknown>[]> {
  return new Promise((resolve, reject) => {
    const request = db.transaction(store).objectStore(store).getAll()
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function deleteQueued(db: IDBDatabase, id: IDBValidKey): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = db.transaction('syncQueue', 'readwrite').objectStore('syncQueue').delete(id)
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error)
  })
}

async function flushQueueFromWorker() {
  const db = await openTempoDB()
  const queue = await readAll(db, 'syncQueue')
  if (!queue.length) {
    db.close()
    return notifyClients()
  }
  const response = await fetch('/api/sync', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ operations: queue }),
  })
  if (response.ok) {
    for (const item of queue) {
      await deleteQueued(db, item.id as IDBValidKey)
    }
  } else if (response.status !== 401 && response.status !== 503) {
    throw new Error(`Background sync failed: ${response.status}`)
  }
  db.close()
  await notifyClients()
}

async function notifyClients() {
  const clients = await self.clients.matchAll({ includeUncontrolled: true })
  clients.forEach((client) => client.postMessage({ type: 'TEMPO_SYNC_REQUEST' }))
}
