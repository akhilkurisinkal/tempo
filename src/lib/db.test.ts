import { afterEach, describe, expect, it } from 'vitest'
import { deleteDB } from 'idb'
import { getAll, getQueue, localDelete, localUpsert, resetDBForTests } from './db'
import type { CalendarEvent, DailySchedule, ShiftBlock } from './types'

afterEach(async () => {
  await resetDBForTests()
  await deleteDB('tempo-shift-health')
})

describe('offline-first writes', () => {
  it('commits data and its sync operation in the same local transaction', async () => {
    const block: ShiftBlock = {
      id: 'block-1',
      start_date: '2026-08-01',
      end_date: '2026-08-31',
      shift_type: 'UK',
      office_weekdays: [2, 4],
      updated_at: '2020-01-01T00:00:00.000Z',
    }
    await localUpsert('shift_blocks', block)
    const [saved] = await getAll<ShiftBlock>('shift_blocks')
    const [queued] = await getQueue()

    expect(saved.shift_type).toBe('UK')
    expect(queued.operation).toBe('upsert')
    expect(queued.record_id).toBe('block-1')
    expect(queued.payload?.updated_at).toBe(saved.updated_at)
  })

  it('deletes locally immediately and queues a remote tombstone operation', async () => {
    const block: ShiftBlock = {
      id: 'block-2',
      start_date: '2026-08-01',
      end_date: '2026-08-31',
      shift_type: 'US',
      office_weekdays: [],
      updated_at: new Date().toISOString(),
    }
    await localUpsert('shift_blocks', block, false)
    await localDelete('shift_blocks', block.id)

    expect(await getAll('shift_blocks')).toHaveLength(0)
    expect((await getQueue())[0].operation).toBe('delete')
  })

  it('keeps legacy shift events but removes old hardcoded health routines', async () => {
    const request = indexedDB.open('tempo-shift-health', 1)
    const legacy = await new Promise<IDBDatabase>((resolve, reject) => {
      request.onupgradeneeded = () => {
        request.result.createObjectStore('daily_schedules', { keyPath: 'id' })
        const queue = request.result.createObjectStore('syncQueue', { keyPath: 'id', autoIncrement: true })
        queue.createIndex('by-queued', 'queued_at')
        queue.createIndex('by-record', 'record_id')
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const schedule: DailySchedule = {
      id: 'legacy-day',
      date: '2026-08-01',
      shift_type: 'US',
      work_mode: 'WFH',
      events: [
        { id: 'legacy-work', type: 'work', title: 'US shift', start: '21:30', end: '07:00' },
        { id: 'legacy-meal', type: 'meal', title: 'Meal 3', start: '00:30' },
      ],
      is_transition: false,
      edited: false,
      updated_at: '2026-08-01T00:00:00.000Z',
    }
    const tx = legacy.transaction('daily_schedules', 'readwrite')
    tx.objectStore('daily_schedules').put(schedule)
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    legacy.close()

    const events = await getAll<CalendarEvent>('calendar_events')
    const [migratedSchedule] = await getAll<DailySchedule>('daily_schedules')
    expect(events.map((event) => event.module_id)).toEqual(['shifts'])
    expect(events.find((event) => event.id === 'legacy-meal')).toBeUndefined()
    expect(migratedSchedule.events).toEqual([])
    expect((await getQueue()).filter((item) => item.table === 'calendar_events' && item.operation === 'delete').map((item) => item.record_id)).toContain('legacy-meal')
  })
})
