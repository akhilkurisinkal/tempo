import { describe, expect, it } from 'vitest'
import { calendarEventsForSchedule, composeSchedules, freeTimeSlots } from './calendar'
import type { DailySchedule } from './types'

const usSchedule: DailySchedule = {
  id: 'us-day',
  date: '2026-07-24',
  shift_type: 'US',
  work_mode: 'WFH',
  events: [
    { id: 'wake', type: 'wake', title: 'Wake', start: '15:30', end: '16:00' },
    { id: 'meal-1', type: 'meal', title: 'Meal 1', start: '16:30', end: '17:00' },
    { id: 'gym', type: 'gym', title: 'Workout', start: '17:30', end: '18:45' },
    { id: 'meal-2', type: 'meal', title: 'Meal 2', start: '19:15', end: '19:45' },
    { id: 'work', type: 'work', title: 'US shift', start: '21:30', end: '07:00' },
    { id: 'meal-3', type: 'meal', title: 'Meal 3', start: '00:30', end: '01:00' },
    { id: 'meal-4', type: 'meal', title: 'Meal 4', start: '04:30', end: '05:00' },
    { id: 'sleep', type: 'sleep', title: 'Sleep', start: '08:00', end: '08:30' },
  ],
  is_transition: false,
  edited: false,
  updated_at: '2026-07-24T00:00:00.000Z',
}

describe('calendar composition', () => {
  it('stores events as independently owned module contributions', () => {
    const contributions = calendarEventsForSchedule(usSchedule)
    expect(contributions.find((event) => event.type === 'work')?.module_id).toBe('shifts')
    expect(contributions.find((event) => event.type === 'meal')?.module_id).toBe('nutrition')
    expect(contributions.find((event) => event.type === 'sleep')?.module_id).toBe('sleep')
    expect(contributions.find((event) => event.title === 'Meal 3')?.day_offset).toBe(1)
  })

  it('reassembles a logical overnight timeline from contributions', () => {
    const contributions = calendarEventsForSchedule(usSchedule)
    const [composed] = composeSchedules([{ ...usSchedule, events: [] }], contributions)
    expect(composed.events.map((event) => event.title)).toEqual(usSchedule.events.map((event) => event.title))
    expect(composed.events.find((event) => event.title === 'Meal 4')?.day_offset).toBe(1)
  })

  it('finds free windows between wake and sleep while respecting an overnight shift', () => {
    const events = composeSchedules([{ ...usSchedule, events: [] }], calendarEventsForSchedule(usSchedule))[0].events
    const free = freeTimeSlots(events)
    expect(free.some((slot) => slot.start === '16:00' && slot.end === '16:30')).toBe(true)
    expect(free.some((slot) => slot.start === '19:45' && slot.end === '21:30')).toBe(true)
    expect(free.every((slot) => slot.endMinutes <= 32 * 60)).toBe(true)
  })
})
