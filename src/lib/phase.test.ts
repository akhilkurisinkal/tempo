import { describe, expect, it } from 'vitest'
import { resolveCurrentPhase } from './phase'
import type { DailySchedule } from './types'

function usDay(date: string): DailySchedule {
  return {
    id: crypto.randomUUID(),
    date,
    shift_type: 'US',
    work_mode: 'WFH',
    events: [
      { id: `wake-${date}`, type: 'wake', title: 'Wake', start: '15:30', end: '16:00' },
      { id: `work-${date}`, type: 'work', title: 'US shift', start: '21:30', end: '07:00' },
      { id: `meal-${date}`, type: 'meal', title: 'Meal 4', start: '04:30', end: '05:00' },
      { id: `wind-${date}`, type: 'wind_down', title: 'Wind-down', start: '07:00', end: '07:45' },
      { id: `sleep-${date}`, type: 'sleep', title: 'Sleep', start: '08:00', end: '08:30' },
    ],
    is_transition: false,
    edited: false,
    updated_at: new Date().toISOString(),
  }
}

describe('current phase calculation', () => {
  it('keeps the previous day overnight shift active after its last meal ends', () => {
    const phase = resolveCurrentPhase(
      [usDay('2026-07-23'), usDay('2026-07-24')],
      new Date('2026-07-24T05:30:00'),
    )

    expect(phase.current?.type).toBe('work')
    expect(phase.current?.title).toBe('US shift')
    expect(phase.next?.type).toBe('wind_down')
    expect(phase.nextSleep?.type).toBe('sleep')
    expect(phase.nextSleep?.start).toBe('08:00')
    expect(phase.minutesToSleep).toBe(150)
  })

  it('shows the meal while it overlaps the longer overnight work block', () => {
    const phase = resolveCurrentPhase(
      [usDay('2026-07-23'), usDay('2026-07-24')],
      new Date('2026-07-24T04:45:00'),
    )

    expect(phase.current?.title).toBe('Meal 4')
  })

  it('returns to work as soon as the overlapping meal window ends', () => {
    const phase = resolveCurrentPhase(
      [usDay('2026-07-23'), usDay('2026-07-24')],
      new Date('2026-07-24T05:01:00'),
    )

    expect(phase.current?.title).toBe('US shift')
  })
})
