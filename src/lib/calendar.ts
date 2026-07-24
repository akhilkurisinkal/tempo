import { moduleForEvent } from './modules'
import type { CalendarEvent, CalendarSource, DailySchedule, ScheduleEvent } from './types'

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

export const minutesOfDay = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

export const timeFromMinutes = (total: number) => {
  const normalized = ((total % 1440) + 1440) % 1440
  return `${String(Math.floor(normalized / 60)).padStart(2, '0')}:${String(normalized % 60).padStart(2, '0')}`
}

export function sourceForEvent(event: ScheduleEvent): CalendarSource {
  return moduleForEvent(event.type) ?? 'core'
}

export function emptyCalendarSchedule(date: string): DailySchedule {
  return {
    id: crypto.randomUUID(),
    date,
    shift_type: 'CALENDAR',
    work_mode: 'PERSONAL',
    events: [],
    is_transition: false,
    edited: true,
    updated_at: new Date().toISOString(),
  }
}

export function calendarEventsForSchedule(
  schedule: DailySchedule,
  prior: CalendarEvent[] = [],
) {
  let dayOffset = 0
  let priorStart: number | undefined
  return schedule.events.map((event, sortOrder): CalendarEvent => {
    const start = minutesOfDay(event.start)
    if (priorStart !== undefined && priorStart - start > 6 * 60) dayOffset += 1
    priorStart = start
    const existing = prior.find((item) =>
      item.id === event.id ||
      (item.module_id === sourceForEvent(event) && item.type === event.type && item.sort_order === sortOrder)
    )
    return {
      id: existing?.id ?? event.id,
      schedule_id: schedule.id,
      date: schedule.date,
      module_id: sourceForEvent(event),
      type: event.type,
      title: event.title,
      start: event.start,
      end: event.end,
      note: event.note,
      day_offset: event.day_offset ?? dayOffset,
      sort_order: sortOrder,
      updated_at: existing?.updated_at ?? schedule.updated_at,
    }
  })
}

export function composeSchedules(records: DailySchedule[], contributions: CalendarEvent[]) {
  return records.map((schedule) => {
    const owned = contributions
      .filter((event) => event.schedule_id === schedule.id)
      .sort((a, b) => a.day_offset * 1440 + minutesOfDay(a.start) - (b.day_offset * 1440 + minutesOfDay(b.start)))
    const events = owned.length
      ? owned.map((event): ScheduleEvent => ({
          id: event.id,
          type: event.type,
          title: event.title,
          start: event.start,
          end: event.end,
          note: event.note,
          source_module: event.module_id,
          day_offset: event.day_offset,
        }))
      : schedule.events
    return { ...schedule, events }
  })
}

export interface FreeTimeSlot {
  id: string
  start: string
  end: string
  dayOffset: number
  endDayOffset: number
  startMinutes: number
  endMinutes: number
  duration: number
}

function positionedEvents(events: ScheduleEvent[]) {
  let inferredOffset = 0
  let priorStart: number | undefined
  return events.map((event) => {
    const startOfDay = minutesOfDay(event.start)
    if (event.day_offset === undefined && priorStart !== undefined && priorStart - startOfDay > 6 * 60) inferredOffset += 1
    const dayOffset = event.day_offset ?? inferredOffset
    priorStart = startOfDay
    const start = dayOffset * 1440 + startOfDay
    let end = start + fallbackDuration[event.type]
    if (event.end) {
      end = dayOffset * 1440 + minutesOfDay(event.end)
      if (end <= start) end += 1440
    }
    return { event, start, end }
  })
}

export function freeTimeSlots(events: ScheduleEvent[], minimumMinutes = 30): FreeTimeSlot[] {
  const positioned = positionedEvents(events)
  if (!positioned.length) return []
  const wake = positioned.find((item) => item.event.type === 'wake')
  const sleep = positioned.find((item) => item.event.type === 'sleep' && item.start > (wake?.start ?? -1))
  const windowStart = wake?.start ?? Math.min(...positioned.map((item) => item.start))
  const windowEnd = sleep?.start ?? Math.max(...positioned.map((item) => item.end))
  if (windowEnd <= windowStart) return []

  const occupied = positioned
    .filter((item) => item.event.type !== 'sleep' && item.end > windowStart && item.start < windowEnd)
    .map((item) => ({ start: Math.max(windowStart, item.start), end: Math.min(windowEnd, item.end) }))
    .sort((a, b) => a.start - b.start)
  const merged: Array<{ start: number; end: number }> = []
  for (const interval of occupied) {
    const last = merged.at(-1)
    if (last && interval.start <= last.end) last.end = Math.max(last.end, interval.end)
    else merged.push({ ...interval })
  }

  const gaps: Array<{ start: number; end: number }> = []
  let cursor = windowStart
  for (const interval of merged) {
    if (interval.start - cursor >= minimumMinutes) gaps.push({ start: cursor, end: interval.start })
    cursor = Math.max(cursor, interval.end)
  }
  if (windowEnd - cursor >= minimumMinutes) gaps.push({ start: cursor, end: windowEnd })

  return gaps.map(({ start, end }) => ({
    id: `free-${start}-${end}`,
    start: timeFromMinutes(start),
    end: timeFromMinutes(end),
    dayOffset: Math.floor(start / 1440),
    endDayOffset: Math.floor(end / 1440),
    startMinutes: start,
    endMinutes: end,
    duration: end - start,
  }))
}
