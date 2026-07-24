import { describe, expect, it } from 'vitest'
import { eventOccurrences } from './notifications'
import type { DailySchedule } from './types'

const schedule = (events: DailySchedule['events']): DailySchedule => ({
  id: 'schedule-1',
  date: '2026-07-24',
  shift_type: 'US',
  work_mode: 'WFH',
  events,
  is_transition: false,
  edited: false,
  updated_at: '2026-07-24T00:00:00.000Z',
})

describe('eventOccurrences', () => {
  it('keeps daytime events on the schedule date', () => {
    const occurrences = eventOccurrences(schedule([
      { id: 'wake', type: 'wake', title: 'Wake', start: '15:30' },
      { id: 'work', type: 'work', title: 'US shift', start: '21:30' },
    ]))

    expect(occurrences.map(({ occursAt }) => occursAt.getDate())).toEqual([24, 24])
  })

  it('moves after-midnight events to the following calendar day', () => {
    const occurrences = eventOccurrences(schedule([
      { id: 'work', type: 'work', title: 'US shift', start: '21:30' },
      { id: 'meal', type: 'meal', title: 'Meal 3', start: '00:30' },
      { id: 'sleep', type: 'sleep', title: 'Sleep', start: '08:00' },
    ]))

    expect(occurrences.map(({ occursAt }) => occursAt.getDate())).toEqual([24, 25, 25])
  })
})
