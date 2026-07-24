import { DBSchema, IDBPDatabase, openDB } from 'idb'
import type {
  AppMeta,
  BaseRecord,
  DailyLog,
  DailySchedule,
  ShiftBlock,
  SyncQueueItem,
  SyncTable,
} from './types'

interface TempoDB extends DBSchema {
  shift_blocks: {
    key: string
    value: ShiftBlock
    indexes: { 'by-start': string; 'by-updated': string }
  }
  daily_schedules: {
    key: string
    value: DailySchedule
    indexes: { 'by-date': string; 'by-updated': string }
  }
  daily_logs: {
    key: string
    value: DailyLog
    indexes: { 'by-date': string; 'by-updated': string }
  }
  syncQueue: {
    key: number
    value: SyncQueueItem
    indexes: { 'by-queued': string; 'by-record': string }
  }
  meta: {
    key: string
    value: AppMeta
  }
}

let database: Promise<IDBPDatabase<TempoDB>> | undefined

export function getDB() {
  database ??= openDB<TempoDB>('tempo-shift-health', 6, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('shift_blocks')) {
        const blocks = db.createObjectStore('shift_blocks', { keyPath: 'id' })
        blocks.createIndex('by-start', 'start_date')
        blocks.createIndex('by-updated', 'updated_at')
      }

      if (!db.objectStoreNames.contains('daily_schedules')) {
        const schedules = db.createObjectStore('daily_schedules', { keyPath: 'id' })
        schedules.createIndex('by-date', 'date', { unique: true })
        schedules.createIndex('by-updated', 'updated_at')
      }

      if (!db.objectStoreNames.contains('daily_logs')) {
        const logs = db.createObjectStore('daily_logs', { keyPath: 'id' })
        logs.createIndex('by-date', 'date', { unique: true })
        logs.createIndex('by-updated', 'updated_at')
      }

      if (!db.objectStoreNames.contains('syncQueue')) {
        const queue = db.createObjectStore('syncQueue', { keyPath: 'id', autoIncrement: true })
        queue.createIndex('by-queued', 'queued_at')
        queue.createIndex('by-record', 'record_id')
      }

      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta', { keyPath: 'key' })
      }
    },
  })
  return database
}

export async function localUpsert<T extends BaseRecord>(table: SyncTable, record: T, enqueue = true) {
  const db = await getDB()
  const updatedRecord = { ...record, updated_at: new Date().toISOString() }
  const stores = enqueue ? [table, 'syncQueue'] as const : [table] as const
  const tx = db.transaction(stores, 'readwrite')
  await tx.objectStore(table).put(updatedRecord as never)
  if (enqueue) {
    await tx.objectStore('syncQueue').add({
      table,
      operation: 'upsert',
      record_id: record.id,
      payload: updatedRecord,
      queued_at: updatedRecord.updated_at,
      attempts: 0,
    })
  }
  await tx.done
  window.dispatchEvent(new CustomEvent('tempo:data-changed', { detail: { table } }))
  void requestBackgroundSync()
  return updatedRecord as T
}

export async function localDelete(table: SyncTable, id: string) {
  const db = await getDB()
  const timestamp = new Date().toISOString()
  const tx = db.transaction([table, 'syncQueue'], 'readwrite')
  await tx.objectStore(table).delete(id)
  await tx.objectStore('syncQueue').add({
    table,
    operation: 'delete',
    record_id: id,
    payload: null,
    queued_at: timestamp,
    attempts: 0,
  })
  await tx.done
  window.dispatchEvent(new CustomEvent('tempo:data-changed', { detail: { table } }))
  void requestBackgroundSync()
}

export async function mergeRemote<T extends BaseRecord>(table: SyncTable, remote: T) {
  const db = await getDB()
  const existing = await db.get(table, remote.id) as T | undefined
  if (!existing || Date.parse(remote.updated_at) > Date.parse(existing.updated_at)) {
    await db.put(table, remote as never)
  }
}

export async function removeRemote(table: SyncTable, id: string) {
  await (await getDB()).delete(table, id)
}

export async function getAll<T>(table: SyncTable): Promise<T[]> {
  return (await getDB()).getAll(table) as Promise<T[]>
}

export async function getByDate<T>(table: 'daily_schedules', date: string) {
  return (await getDB()).getFromIndex(table, 'by-date', date) as Promise<T | undefined>
}

export async function getQueue() {
  return (await getDB()).getAllFromIndex('syncQueue', 'by-queued')
}

export async function deleteQueueItem(id: number) {
  return (await getDB()).delete('syncQueue', id)
}

export async function updateQueueItem(item: SyncQueueItem) {
  return (await getDB()).put('syncQueue', item)
}

export async function getMeta(key: string) {
  return (await getDB()).get('meta', key)
}

export async function setMeta(key: string, value: string) {
  return (await getDB()).put('meta', { key, value })
}

export async function deleteMeta(key: string) {
  return (await getDB()).delete('meta', key)
}

export async function requestPersistentStorage() {
  if (navigator.storage?.persist) return navigator.storage.persist()
  return false
}

async function requestBackgroundSync() {
  try {
    if (!('serviceWorker' in navigator)) return
    const registration = await navigator.serviceWorker.ready
    if ('sync' in registration) {
      await (registration as ServiceWorkerRegistration & {
        sync: { register(tag: string): Promise<void> }
      }).sync.register('tempo-sync')
    }
  } catch {
    // Background Sync can be present but policy-blocked. The online-event and
    // 30-second in-app sync paths remain active.
  }
}

export async function resetDBForTests() {
  if (database) (await database).close()
  database = undefined
}
