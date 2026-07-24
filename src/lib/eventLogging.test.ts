import { describe, expect, it } from 'vitest'
import { applyEventLog } from './eventLogging'
import { emptyDailyLog, type DailySchedule } from './types'

const schedule: DailySchedule = {
  id: 'schedule-1',
  date: '2026-07-24',
  shift_type: 'APAC',
  work_mode: 'WFH',
  events: [
    { id: 'wake', type: 'wake', title: 'Wake', start: '05:00', end: '05:30' },
    { id: 'meal-1', type: 'meal', title: 'Meal 1', start: '08:00' },
    { id: 'meal-2', type: 'meal', title: 'Meal 2', start: '12:00' },
    { id: 'gym', type: 'gym', title: 'Workout', start: '16:00', end: '17:00' },
  ],
  is_transition: false,
  edited: false,
  updated_at: new Date().toISOString(),
}

describe('event logging', () => {
  it('accepts a past wake time instead of forcing the current time', () => {
    const wake = schedule.events.find((event) => event.type === 'wake')!
    const result = applyEventLog(emptyDailyLog(schedule.date), wake, schedule, '05:12', 'done')
    expect(result.sleep.wake_time).toBe('05:12')
    expect(result.event_logs[wake.id].logged_time).toBe('05:12')
  })

  it('maps a meal event into the existing four-meal checklist', () => {
    const meal = schedule.events.filter((event) => event.type === 'meal')[1]
    const result = applyEventLog(emptyDailyLog(schedule.date), meal, schedule, '12:42', 'done')
    expect(result.meals[1]).toMatchObject({ logged: true, logged_at: '12:42' })
  })

  it('records a skipped event without falsely completing it', () => {
    const gym = schedule.events.find((event) => event.type === 'gym')!
    const result = applyEventLog(emptyDailyLog(schedule.date), gym, schedule, '18:00', 'skipped')
    expect(result.workout.done).toBe(false)
    expect(result.event_logs[gym.id].status).toBe('skipped')
  })

  it('stores an after-midnight US shift log on the following calendar date', () => {
    const usSchedule: DailySchedule = {
      ...schedule,
      shift_type: 'US',
      events: [{ id: 'us-work', type: 'work', title: 'US shift', start: '21:30', end: '07:00' }],
    }
    const shift = usSchedule.events.find((event) => event.type === 'work')!
    const result = applyEventLog(emptyDailyLog(usSchedule.date), shift, usSchedule, '06:55', 'done')
    const occurredAt = new Date(result.event_logs[shift.id].occurred_at)

    expect(result.date).toBe('2026-07-24')
    expect(occurredAt.getDate()).toBe(25)
    expect(occurredAt.getHours()).toBe(6)
  })
})
