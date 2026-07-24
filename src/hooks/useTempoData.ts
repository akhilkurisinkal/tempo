import { useCallback, useEffect, useState } from 'react'
import { getAll, localDelete, localUpsert } from '../lib/db'
import { generateSchedules } from '../lib/templates'
import type { DailySchedule, ShiftBlock } from '../lib/types'

export function useTempoData(date: string) {
  const [blocks, setBlocks] = useState<ShiftBlock[]>([])
  const [schedules, setSchedules] = useState<DailySchedule[]>([])
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    const [nextBlocks, nextSchedules] = await Promise.all([
      getAll<ShiftBlock>('shift_blocks'),
      getAll<DailySchedule>('daily_schedules'),
    ])
    setBlocks(nextBlocks.sort((a, b) => a.start_date.localeCompare(b.start_date)))
    setSchedules(nextSchedules.sort((a, b) => a.date.localeCompare(b.date)))
    setLoading(false)
  }, [])

  useEffect(() => {
    void refresh()
    window.addEventListener('tempo:data-changed', refresh)
    return () => window.removeEventListener('tempo:data-changed', refresh)
  }, [refresh])

  const saveBlock = async (block: ShiftBlock) => {
    await localUpsert('shift_blocks', block)
    const allBlocks = [...blocks.filter((item) => item.id !== block.id), block]
    const generated = generateSchedules(allBlocks)
    for (const schedule of generated) {
      const existing = schedules.find((item) => item.date === schedule.date)
      if (existing?.edited) continue
      await localUpsert('daily_schedules', { ...schedule, id: existing?.id ?? schedule.id })
    }
  }

  const deleteBlock = async (id: string) => {
    await localDelete('shift_blocks', id)
  }

  return {
    blocks,
    schedules,
    selectedSchedule: schedules.find((item) => item.date === date),
    saveBlock,
    deleteBlock,
    saveSchedule: (schedule: DailySchedule) => localUpsert('daily_schedules', schedule),
    loading,
    refresh,
  }
}
