import { describe, expect, it } from 'vitest'
import { generateSchedules } from './shiftSchedules'
import type { ShiftBlock } from './types'

const block = (partial: Partial<ShiftBlock>): ShiftBlock => ({
  id: crypto.randomUUID(),
  start_date: '2026-08-01',
  end_date: '2026-08-07',
  shift_type: 'UK',
  office_weekdays: [2, 4],
  updated_at: new Date().toISOString(),
  ...partial,
})

describe('shift calendar contributions', () => {
  it('uses selected office weekdays and publishes only shift-owned events', () => {
    const schedules = generateSchedules([block({})])
    expect(schedules.filter((schedule) => schedule.work_mode === 'OFFICE')).toHaveLength(2)
    expect(schedules.flatMap((day) => day.events).every((item) => ['work', 'commute'].includes(item.type))).toBe(true)
    expect(schedules.flatMap((day) => day.events).every((item) => item.source_module === 'shifts')).toBe(true)
  })

  it('does not manufacture health routines or transition days between shifts', () => {
    const schedules = generateSchedules([
      block({ end_date: '2026-08-03' }),
      block({ start_date: '2026-08-07', end_date: '2026-08-10', shift_type: 'US', office_weekdays: [] }),
    ])
    expect(schedules.some((schedule) => schedule.is_transition)).toBe(false)
    expect(schedules.flatMap((day) => day.events).some((item) => ['wake', 'meal', 'gym', 'sleep'].includes(item.type))).toBe(false)
  })
})
