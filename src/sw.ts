/// <reference lib="webworker" />
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching'
import { clientsClaim } from 'workbox-core'
import { registerRoute } from 'workbox-routing'
import { CacheFirst, NetworkFirst, StaleWhileRevalidate } from 'workbox-strategies'
import { ExpirationPlugin } from 'workbox-expiration'

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Array<unknown> }

self.skipWaiting()
clientsClaim()
cleanupOutdatedCaches()
precacheAndRoute(self.__WB_MANIFEST)

self.addEventListener('activate', (event) => {
  event.waitUntil(Promise.all([
    caches.delete('tempo-pages'),
    caches.delete('tempo-assets'),
  ]))
})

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
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY

function openTempoDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    // Do not request a version here: the app owns schema upgrades and legacy
    // event migration. The worker only opens whichever version is current.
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

function readMeta(db: IDBDatabase, key: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const request = db.transaction('meta').objectStore('meta').get(key)
    request.onsuccess = () => resolve(request.result?.value ?? '')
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
  if (!SUPABASE_URL || !SUPABASE_KEY) return notifyClients()
  const db = await openTempoDB()
  const token = await readMeta(db, 'supabase_access_token')
  if (!token) return notifyClients()
  const queue = await readAll(db, 'syncQueue')
  for (const item of queue) {
    const table = String(item.table)
    const recordId = String(item.record_id)
    const isDelete = item.operation === 'delete'
    const response = await fetch(
      `${SUPABASE_URL}/rest/v1/${table}${isDelete ? `?id=eq.${encodeURIComponent(recordId)}` : ''}`,
      {
        method: isDelete ? 'DELETE' : 'POST',
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          Prefer: isDelete ? 'return=minimal' : 'resolution=merge-duplicates,return=minimal',
        },
        body: isDelete ? undefined : JSON.stringify(item.payload),
      },
    )
    if (!response.ok) throw new Error(`Background sync failed: ${response.status}`)
    await deleteQueued(db, item.id as IDBValidKey)
  }
  db.close()
  await notifyClients()
}

async function notifyClients() {
  const clients = await self.clients.matchAll({ includeUncontrolled: true })
  clients.forEach((client) => client.postMessage({ type: 'TEMPO_SYNC_REQUEST' }))
}
