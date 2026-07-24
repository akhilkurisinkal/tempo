import { afterEach, describe, expect, it } from 'vitest'
import { deleteDB } from 'idb'
import { getAll, getQueue, localDelete, localUpsert, resetDBForTests } from './db'
import type { ShiftBlock } from './types'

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
})
