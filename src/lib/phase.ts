import type { DailySchedule, ScheduleEvent } from './types'

export interface PhaseState {
  current?: ScheduleEvent
  next?: ScheduleEvent
  nextSleep?: ScheduleEvent
  minutes: number
  minutesToSleep?: number
}

interface EventMoment {
  event: ScheduleEvent
  start: Date
  end: Date
}

const fallbackDuration: Record<ScheduleEvent['type'], number> = {
  wake: 30,
  meal: 30,
  gym: 60,
  work: 60,
  commute: 90,
  wind_down: 45,
  sleep: 8 * 60,
  custom: 60,
}

function minutesFromTime(time: string) {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

function dateAtMinutes(date: string, minutes: number) {
  const value = new Date(`${date}T00:00:00`)
  value.setMinutes(minutes)
  return value
}

function buildMoments(schedules: DailySchedule[]) {
  const moments: EventMoment[] = []

  for (const schedule of schedules) {
    let dayOffset = 0
    let previousStart = -1

    for (const event of schedule.events) {
      const startMinutes = minutesFromTime(event.start)
      if (previousStart >= 0 && startMinutes < previousStart - 180) dayOffset += 1
      previousStart = startMinutes

      const absoluteStartMinutes = startMinutes + dayOffset * 1440
      const start = dateAtMinutes(schedule.date, absoluteStartMinutes)
      let end = new Date(start.getTime() + fallbackDuration[event.type] * 60_000)

      if (event.end && event.type !== 'sleep') {
        let endMinutes = minutesFromTime(event.end) + dayOffset * 1440
        if (endMinutes <= absoluteStartMinutes) endMinutes += 1440
        end = dateAtMinutes(schedule.date, endMinutes)
      }

      moments.push({ event, start, end })
    }
  }

  moments.sort((a, b) => a.start.getTime() - b.start.getTime())

  // A sleep event's optional end is an onset window, not the end of sleep.
  // Keep sleep active until the next scheduled wake across the day boundary.
  moments.forEach((moment) => {
    if (moment.event.type !== 'sleep') return
    const nextWake = moments.find((candidate) =>
      candidate.event.type === 'wake' && candidate.start > moment.start
    )
    if (nextWake) moment.end = nextWake.start
  })

  return moments
}

export function resolveCurrentPhase(schedules: DailySchedule[], now = new Date()): PhaseState {
  if (!schedules.length) return { minutes: 0 }
  const moments = buildMoments(schedules)
  const active = moments
    .filter((moment) => moment.start <= now && moment.end > now)
    .sort((a, b) => b.start.getTime() - a.start.getTime())
  const upcoming = moments.find((moment) => moment.start > now)
  const sleepMoment =
    active.find((moment) => moment.event.type === 'sleep') ??
    moments.find((moment) => moment.event.type === 'sleep' && moment.start > now)

  return {
    current: active[0]?.event,
    next: upcoming?.event,
    nextSleep: sleepMoment?.event,
    minutes: upcoming ? Math.max(0, Math.round((upcoming.start.getTime() - now.getTime()) / 60_000)) : 0,
    minutesToSleep: sleepMoment
      ? Math.max(0, Math.round((sleepMoment.start.getTime() - now.getTime()) / 60_000))
      : undefined,
  }
}
