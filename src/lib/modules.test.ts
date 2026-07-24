import { describe, expect, it } from 'vitest'
import { defaultTempoModuleState, isEventEnabled, schedulesForModules } from './modules'
import type { DailySchedule } from './types'

const schedule: DailySchedule = {
  id: 'day',
  date: '2026-07-24',
  shift_type: 'UK',
  work_mode: 'WFH',
  events: [
    { id: 'wake', type: 'wake', title: 'Wake', start: '09:30' },
    { id: 'meal', type: 'meal', title: 'Meal 1', start: '10:30' },
    { id: 'gym', type: 'gym', title: 'Gym', start: '11:15' },
    { id: 'work', type: 'work', title: 'UK shift', start: '13:30' },
  ],
  is_transition: false,
  edited: false,
  updated_at: '2026-07-24T00:00:00.000Z',
}

describe('Tempo modules', () => {
  it('keeps all built-in modules enabled by default', () => {
    expect(isEventEnabled('meal', defaultTempoModuleState)).toBe(true)
    expect(isEventEnabled('work', defaultTempoModuleState)).toBe(true)
  })

  it('removes only events owned by disabled modules', () => {
    const filtered = schedulesForModules([schedule], {
      ...defaultTempoModuleState,
      nutrition: false,
      workout: false,
    })

    expect(filtered[0].events.map((event) => event.type)).toEqual(['wake', 'work'])
    expect(schedule.events).toHaveLength(4)
  })

  it('treats Shift Planner as an optional calendar contributor', () => {
    const filtered = schedulesForModules([schedule], {
      ...defaultTempoModuleState,
      shifts: false,
    })

    expect(filtered[0].events.map((event) => event.type)).toEqual(['wake', 'meal', 'gym'])
  })
})
