import { DBSchema, IDBPDatabase, openDB } from 'idb'
import type {
  AppMeta,
  BaseRecord,
  CalendarEvent,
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
  calendar_events: {
    key: string
    value: CalendarEvent
    indexes: { 'by-date': string; 'by-schedule': string; 'by-updated': string }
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
  database ??= openDB<TempoDB>('tempo-shift-health', 4, {
    async upgrade(db, oldVersion, _newVersion, transaction) {
      if (oldVersion < 1) {
        const blocks = db.createObjectStore('shift_blocks', { keyPath: 'id' })
        blocks.createIndex('by-start', 'start_date')
        blocks.createIndex('by-updated', 'updated_at')

        const schedules = db.createObjectStore('daily_schedules', { keyPath: 'id' })
        schedules.createIndex('by-date', 'date', { unique: true })
        schedules.createIndex('by-updated', 'updated_at')

        const logs = db.createObjectStore('daily_logs', { keyPath: 'id' })
        logs.createIndex('by-date', 'date', { unique: true })
        logs.createIndex('by-updated', 'updated_at')

        const queue = db.createObjectStore('syncQueue', { keyPath: 'id', autoIncrement: true })
        queue.createIndex('by-queued', 'queued_at')
        queue.createIndex('by-record', 'record_id')

        db.createObjectStore('meta', { keyPath: 'key' })
      }
      if (oldVersion < 2) {
        const events = db.createObjectStore('calendar_events', { keyPath: 'id' })
        events.createIndex('by-date', 'date')
        events.createIndex('by-schedule', 'schedule_id')
        events.createIndex('by-updated', 'updated_at')

        let cursor = await transaction.objectStore('daily_schedules').openCursor()
        while (cursor) {
          const schedule = cursor.value
          let dayOffset = 0
          let priorStart: number | undefined
          for (const [sortOrder, event] of schedule.events.entries()) {
            const start = minutesOfDay(event.start)
            if (priorStart !== undefined && priorStart - start > 6 * 60) dayOffset += 1
            priorStart = start
            const migratedEvent: CalendarEvent = {
              ...event,
              schedule_id: schedule.id,
              date: schedule.date,
              module_id: sourceForType(event.type),
              day_offset: dayOffset,
              sort_order: sortOrder,
              updated_at: schedule.updated_at,
            }
            await events.put(migratedEvent)
            if (db.objectStoreNames.contains('syncQueue')) {
              await transaction.objectStore('syncQueue').add({
                table: 'calendar_events',
                operation: 'upsert',
                record_id: migratedEvent.id,
                payload: migratedEvent,
                queued_at: migratedEvent.updated_at,
                attempts: 0,
              })
            }
          }
          await cursor.update({ ...schedule, events: [] })
          cursor = await cursor.continue()
        }
      }
      if (oldVersion < 4 && db.objectStoreNames.contains('calendar_events')) {
        const events = transaction.objectStore('calendar_events')
        let cursor = await events.openCursor()
        while (cursor) {
          const event = cursor.value
          if (event.module_id === 'sleep' || event.module_id === 'nutrition' || event.module_id === 'workout') {
            await cursor.delete()
            if (db.objectStoreNames.contains('syncQueue')) {
              await transaction.objectStore('syncQueue').add({
                table: 'calendar_events',
                operation: 'delete',
                record_id: event.id,
                payload: null,
                queued_at: new Date().toISOString(),
                attempts: 0,
              })
            }
          }
          cursor = await cursor.continue()
        }
      }
    },
  })
  return database
}

const minutesOfDay = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

const sourceForType = (type: CalendarEvent['type']): CalendarEvent['module_id'] => {
  if (type === 'work' || type === 'commute') return 'shifts'
  if (type === 'wake' || type === 'wind_down' || type === 'sleep') return 'sleep'
  if (type === 'meal') return 'nutrition'
  if (type === 'gym') return 'workout'
  return 'core'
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

export async function getAll<T>(table: SyncTable): Promise<T[]> {
  return (await getDB()).getAll(table) as Promise<T[]>
}

export async function getByDate<T>(table: 'daily_schedules' | 'daily_logs', date: string) {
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
