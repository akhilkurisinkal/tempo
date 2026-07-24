import { deleteQueueItem, getMeta, getQueue, mergeRemote, setMeta, updateQueueItem } from './db'
import { hasSupabaseConfig, supabase } from './supabase'
import type { BaseRecord, SyncTable } from './types'

const tables: SyncTable[] = ['shift_blocks', 'daily_schedules']
let syncing = false

export type SyncStatus = 'local-only' | 'offline' | 'syncing' | 'synced' | 'error'
type Listener = (status: SyncStatus, pending?: number) => void
const listeners = new Set<Listener>()
const emit = (status: SyncStatus, pending?: number) => listeners.forEach((listener) => listener(status, pending))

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
  if (!hasSupabaseConfig || !supabase) {
    emit('local-only', (await getQueue()).length)
    return false
  }

  const { data: sessionData } = await supabase.auth.getSession()
  if (!sessionData.session) {
    emit('local-only', (await getQueue()).length)
    return false
  }

  syncing = true
  const queue = await getQueue()
  emit('syncing', queue.length)
  try {
    for (const item of queue) {
      if (!(tables as string[]).includes(item.table)) {
        if (item.id !== undefined) await deleteQueueItem(item.id)
        continue
      }
      if (item.attempts > 0) {
        const backoffMs = Math.min(60_000, 1000 * 2 ** item.attempts)
        if (Date.now() - Date.parse(item.queued_at) < backoffMs) continue
      }
      const result = item.operation === 'delete'
        ? await supabase.from(item.table).delete().eq('id', item.record_id)
        : await supabase.from(item.table).upsert(item.payload!, { onConflict: 'id' })

      if (result.error) {
        await updateQueueItem({
          ...item,
          attempts: item.attempts + 1,
          last_error: result.error.message,
          queued_at: new Date().toISOString(),
        })
      } else if (item.id !== undefined) {
        await deleteQueueItem(item.id)
      }
    }
    await pullRemoteChanges()
    const pending = (await getQueue()).length
    emit(pending ? 'error' : 'synced', pending)
    return pending === 0
  } catch {
    emit('error', (await getQueue()).length)
    return false
  } finally {
    syncing = false
  }
}

export async function pullRemoteChanges() {
  if (!navigator.onLine || !hasSupabaseConfig || !supabase) return
  const { data: sessionData } = await supabase.auth.getSession()
  if (!sessionData.session) return

  const syncCursorKey = `last_synced_at:${sessionData.session.user.id}`
  const lastSync = (await getMeta(syncCursorKey))?.value ?? '1970-01-01T00:00:00.000Z'
  let newest = lastSync
  for (const table of tables) {
    const { data, error } = await supabase
      .from(table)
      .select('*')
      .gt('updated_at', lastSync)
      .order('updated_at', { ascending: true })
    if (error) throw error
    for (const record of (data ?? []) as BaseRecord[]) {
      await mergeRemote(table, record)
      if (record.updated_at > newest) newest = record.updated_at
    }
  }
  await setMeta(syncCursorKey, newest)
  window.dispatchEvent(new CustomEvent('tempo:data-changed'))
}

export function startSyncEngine() {
  const online = () => {
    emit('syncing')
    void flushSyncQueue()
  }
  const offline = () => emit('offline')
  window.addEventListener('online', online)
  window.addEventListener('offline', offline)
  navigator.serviceWorker?.addEventListener('message', (event) => {
    if (event.data?.type === 'TEMPO_SYNC_REQUEST') void flushSyncQueue()
  })
  const authSubscription = supabase?.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') void flushSyncQueue()
  }).data.subscription
  const interval = window.setInterval(() => {
    if (navigator.onLine) void flushSyncQueue()
  }, 30_000)
  void flushSyncQueue()
  return () => {
    window.removeEventListener('online', online)
    window.removeEventListener('offline', offline)
    window.clearInterval(interval)
    authSubscription?.unsubscribe()
  }
}
