import type { DailyLog, DailySchedule, ScheduleEvent } from './types'

const minutesOfDay = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

function eventDayOffset(schedule: DailySchedule | undefined, event: ScheduleEvent) {
  if (!schedule) return 0
  let offset = 0
  let priorStart: number | undefined
  for (const candidate of schedule.events) {
    const start = minutesOfDay(candidate.start)
    if (priorStart !== undefined && priorStart - start > 6 * 60) offset += 1
    if (candidate.id === event.id) return offset
    priorStart = start
  }
  return 0
}

export function eventOccurredAt(
  schedule: DailySchedule | undefined,
  event: ScheduleEvent,
  loggedTime: string,
) {
  const anchor = schedule?.date ?? new Date().toISOString().slice(0, 10)
  const occurredAt = new Date(`${anchor}T${loggedTime}:00`)
  occurredAt.setDate(occurredAt.getDate() + eventDayOffset(schedule, event))
  const crossesMidnight = event.end && minutesOfDay(event.end) <= minutesOfDay(event.start)
  if (crossesMidnight && minutesOfDay(loggedTime) < minutesOfDay(event.start)) {
    occurredAt.setDate(occurredAt.getDate() + 1)
  }
  return occurredAt.toISOString()
}

export function getEventStatus(
  log: DailyLog | undefined,
  event: ScheduleEvent,
  sourceSchedule: DailySchedule | undefined,
) {
  const direct = log?.event_logs?.[event.id]
  if (direct) return direct.status
  if (!log) return undefined
  if (event.type === 'wake' && log.sleep.wake_time) return 'done'
  if (event.type === 'sleep' && log.sleep.bed_time) return 'done'
  if (event.type === 'gym' && log.workout.done) return 'done'
  if (event.type === 'meal') {
    const mealIndex = sourceSchedule?.events
      .filter((item) => item.type === 'meal')
      .findIndex((item) => item.id === event.id) ?? -1
    if (mealIndex >= 0 && log.meals[mealIndex]?.logged) return 'done'
  }
  return undefined
}

export function applyEventLog(
  log: DailyLog,
  event: ScheduleEvent,
  sourceSchedule: DailySchedule | undefined,
  loggedTime: string,
  status: 'done' | 'skipped',
): DailyLog {
  const entry = {
    event_id: event.id,
    event_type: event.type,
    title: event.title,
    scheduled_time: event.start,
    logged_time: loggedTime,
    occurred_at: eventOccurredAt(sourceSchedule, event, loggedTime),
    status,
    logged_at: new Date().toISOString(),
  } as const

  const next: DailyLog = {
    ...log,
    event_logs: { ...(log.event_logs ?? {}), [event.id]: entry },
    updated_at: new Date().toISOString(),
  }

  if (status === 'skipped') return next

  if (event.type === 'wake') {
    next.sleep = { ...next.sleep, wake_time: loggedTime }
  } else if (event.type === 'sleep') {
    next.sleep = { ...next.sleep, bed_time: loggedTime }
  } else if (event.type === 'gym') {
    next.workout = { ...next.workout, done: true, completed_at: loggedTime }
  } else if (event.type === 'meal') {
    const mealIndex = sourceSchedule?.events
      .filter((item) => item.type === 'meal')
      .findIndex((item) => item.id === event.id) ?? -1
    if (mealIndex >= 0) {
      next.meals = next.meals.map((meal, index) =>
        index === mealIndex ? { ...meal, logged: true, logged_at: loggedTime } : meal
      )
    }
  }

  return next
}
