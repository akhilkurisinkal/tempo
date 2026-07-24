import { deleteQueueItem, getMeta, getQueue, mergeRemote, removeRemote, setMeta, updateQueueItem } from './db'
import type { BaseRecord, SyncTable } from './types'

const tables: SyncTable[] = ['shift_blocks', 'daily_schedules']
let syncing = false

export type SyncStatus = 'local-only' | 'offline' | 'syncing' | 'synced' | 'error'
type Listener = (status: SyncStatus, pending?: number) => void
const listeners = new Set<Listener>()
const emit = (status: SyncStatus, pending?: number) => listeners.forEach((listener) => listener(status, pending))

interface PullRecord {
  table: SyncTable
  record_id: string
  payload: BaseRecord | null
  updated_at: string
  deleted: boolean
}

export function subscribeToSync(listener: Listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export async function flushSyncQueue() {
  if (syncing) return false
  if (!navigator.onLine) {
    emit('offline')
    return false
  }

  syncing = true
  const queue = await getQueue()
  emit('syncing', queue.length)
  try {
    if (queue.length) {
      const response = await fetch('/api/sync', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ operations: queue }),
      })
      if ([401, 404, 503].includes(response.status) || !response.headers.get('content-type')?.includes('application/json')) {
        emit('local-only', queue.length)
        return false
      }
      if (!response.ok) throw new Error(`Sync rejected with status ${response.status}`)
      for (const item of queue) {
        if (item.id !== undefined) await deleteQueueItem(item.id)
      }
    }

    const pulled = await pullRemoteChanges()
    if (!pulled) {
      emit('local-only', (await getQueue()).length)
      return false
    }
    const pending = (await getQueue()).length
    emit(pending ? 'error' : 'synced', pending)
    return pending === 0
  } catch (error) {
    for (const item of queue) {
      await updateQueueItem({
        ...item,
        attempts: item.attempts + 1,
        last_error: error instanceof Error ? error.message : 'Cloud sync failed',
      })
    }
    emit('error', (await getQueue()).length)
    return false
  } finally {
    syncing = false
  }
}

export async function pullRemoteChanges() {
  if (!navigator.onLine) return false
  const cursorKey = 'tempo_cloud_sync_cursor'
  const lastSync = (await getMeta(cursorKey))?.value ?? '1970-01-01T00:00:00.000Z'
  const response = await fetch(`/api/sync?since=${encodeURIComponent(lastSync)}`, {
    credentials: 'include',
  })
  if ([401, 404, 503].includes(response.status) || !response.headers.get('content-type')?.includes('application/json')) return false
  if (!response.ok) throw new Error(`Cloud pull failed with status ${response.status}`)

  const result = await response.json() as { records: PullRecord[]; cursor: string }
  for (const record of result.records) {
    if (!(tables as string[]).includes(record.table)) continue
    if (record.deleted) await removeRemote(record.table, record.record_id)
    else if (record.payload) await mergeRemote(record.table, record.payload)
  }
  await setMeta(cursorKey, result.cursor)
  window.dispatchEvent(new CustomEvent('tempo:data-changed'))
  return true
}

export function startSyncEngine() {
  const online = () => {
    emit('syncing')
    void flushSyncQueue()
  }
  const offline = () => emit('offline')
  const workerMessage = (event: MessageEvent) => {
    if (event.data?.type === 'TEMPO_SYNC_REQUEST') void flushSyncQueue()
  }
  window.addEventListener('online', online)
  window.addEventListener('offline', offline)
  navigator.serviceWorker?.addEventListener('message', workerMessage)
  const interval = window.setInterval(() => {
    if (navigator.onLine) void flushSyncQueue()
  }, 30_000)
  void flushSyncQueue()
  return () => {
    window.removeEventListener('online', online)
    window.removeEventListener('offline', offline)
    navigator.serviceWorker?.removeEventListener('message', workerMessage)
    window.clearInterval(interval)
  }
}
