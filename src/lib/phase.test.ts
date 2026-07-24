import { describe, expect, it } from 'vitest'
import { resolveCurrentPhase } from './phase'
import { templateFor } from './templates'
import type { DailySchedule } from './types'

function usDay(date: string): DailySchedule {
  return {
    id: crypto.randomUUID(),
    date,
    shift_type: 'US',
    work_mode: 'WFH',
    events: templateFor('US', 'WFH'),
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
