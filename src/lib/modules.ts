import type { DailySchedule, ScheduleEvent } from './types'

export type TempoModuleId = 'shifts' | 'sleep' | 'nutrition' | 'workout'
export type TempoModuleState = Record<TempoModuleId, boolean>

export interface TempoModuleManifest {
  id: TempoModuleId
  name: string
  shortName: string
  description: string
  accent: 'uk' | 'apac' | 'us' | 'transition'
  eventTypes: ScheduleEvent['type'][]
  permissions: string[]
}

export const tempoModules: TempoModuleManifest[] = [
  {
    id: 'shifts',
    name: 'Shift Planner',
    shortName: 'Shifts',
    description: 'Rotations, office days, work blocks, and commute windows.',
    accent: 'uk',
    eventTypes: ['work', 'commute'],
    permissions: ['Write shift and commute events', 'Read its own rotation blocks', 'Schedule shift and commute reminders'],
  },
  {
    id: 'sleep',
    name: 'Sleep & Recovery',
    shortName: 'Sleep',
    description: 'Wake, wind-down, sleep timing, quality, energy, and fatigue.',
    accent: 'transition',
    eventTypes: ['wake', 'wind_down', 'sleep'],
    permissions: ['Read shift timing', 'Write sleep and recovery logs', 'Schedule wake and sleep reminders'],
  },
  {
    id: 'nutrition',
    name: 'Food & Nutrition',
    shortName: 'Nutrition',
    description: 'Four-meal rhythm, calories, protein, and meal consistency.',
    accent: 'apac',
    eventTypes: ['meal'],
    permissions: ['Read shift and workout timing', 'Write meal and macro logs', 'Schedule meal reminders'],
  },
  {
    id: 'workout',
    name: 'Workout',
    shortName: 'Workout',
    description: 'Hypertrophy sessions, muscle groups, duration, and consistency.',
    accent: 'us',
    eventTypes: ['gym'],
    permissions: ['Read sleep and shift timing', 'Write workout logs', 'Schedule training reminders'],
  },
]

export const defaultTempoModuleState: TempoModuleState = {
  shifts: true,
  sleep: true,
  nutrition: true,
  workout: true,
}

const moduleByEvent = new Map<ScheduleEvent['type'], TempoModuleId>(
  tempoModules.flatMap((module) => module.eventTypes.map((type) => [type, module.id] as const)),
)

export function moduleForEvent(type: ScheduleEvent['type']) {
  return moduleByEvent.get(type)
}

export function isEventEnabled(type: ScheduleEvent['type'], enabled: TempoModuleState) {
  const owner = moduleForEvent(type)
  return owner ? enabled[owner] : true
}

export function schedulesForModules(schedules: DailySchedule[], enabled: TempoModuleState) {
  return schedules.map((schedule) => ({
    ...schedule,
    events: schedule.events.filter((event) => isEventEnabled(event.type, enabled)),
  }))
}
