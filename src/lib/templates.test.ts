import { describe, expect, it } from 'vitest'
import { generateSchedules } from './templates'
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

describe('schedule generation', () => {
  it('uses selected office weekdays and keeps four meals', () => {
    const schedules = generateSchedules([block({})])
    const officeDays = schedules.filter((schedule) => schedule.work_mode === 'OFFICE')
    expect(officeDays).toHaveLength(2)
    expect(schedules.every((day) => day.events.filter((item) => item.type === 'meal').length === 4)).toBe(true)
  })

  it('removes work and commute from weekly off days but keeps the health routine', () => {
    const schedules = generateSchedules([block({ days_off_weekdays: [6, 0] })])
    const daysOff = schedules.filter((schedule) => schedule.is_day_off)

    expect(daysOff).toHaveLength(2)
    expect(daysOff.every((day) => day.events.every((item) => item.type !== 'work' && item.type !== 'commute'))).toBe(true)
    expect(daysOff.every((day) => day.events.filter((item) => item.type === 'meal').length === 4)).toBe(true)
    expect(daysOff.every((day) => day.events.some((item) => item.type === 'sleep'))).toBe(true)
  })

  it('fills a three-day gap between different shifts with transition days', () => {
    const schedules = generateSchedules([
      block({ end_date: '2026-08-03' }),
      block({ start_date: '2026-08-07', end_date: '2026-08-10', shift_type: 'US', office_weekdays: [] }),
    ])
    const transitions = schedules.filter((schedule) => schedule.is_transition)
    expect(transitions).toHaveLength(3)
    expect(transitions.every((day) => day.events.filter((item) => item.type === 'meal').length === 4)).toBe(true)
  })
})
