import { useCallback, useEffect, useMemo, useState } from 'react'
import { format } from 'date-fns'
import { calendarEventsForSchedule, composeSchedules, emptyCalendarSchedule } from '../lib/calendar'
import { getAll, localDelete, localUpsert } from '../lib/db'
import { sourceForEvent } from '../lib/calendar'
import { generateSchedules } from '../lib/shiftSchedules'
import type { CalendarEvent, DailyLog, DailySchedule, ShiftBlock } from '../lib/types'

export function useTempoData(date: string) {
  const [blocks, setBlocks] = useState<ShiftBlock[]>([])
  const [scheduleRecords, setScheduleRecords] = useState<DailySchedule[]>([])
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([])
  const [logs, setLogs] = useState<DailyLog[]>([])
  const [loading, setLoading] = useState(true)
  const schedules = useMemo(
    () => composeSchedules(scheduleRecords, calendarEvents).sort((a, b) => a.date.localeCompare(b.date)),
    [calendarEvents, scheduleRecords],
  )

  const refresh = useCallback(async () => {
    const [nextBlocks, nextSchedules, nextEvents, nextLogs] = await Promise.all([
      getAll<ShiftBlock>('shift_blocks'),
      getAll<DailySchedule>('daily_schedules'),
      getAll<CalendarEvent>('calendar_events'),
      getAll<DailyLog>('daily_logs'),
    ])
    setBlocks(nextBlocks.sort((a, b) => a.start_date.localeCompare(b.start_date)))
    setScheduleRecords(nextSchedules)
    setCalendarEvents(nextEvents)
    setLogs(nextLogs)
    setLoading(false)
  }, [])

  useEffect(() => {
    void refresh()
    window.addEventListener('tempo:data-changed', refresh)
    return () => window.removeEventListener('tempo:data-changed', refresh)
  }, [refresh])

  const saveBlock = async (block: ShiftBlock) => {
    await localUpsert('shift_blocks', block)
    const allBlocks = [...blocks.filter((item) => item.id !== block.id), block]
    const generated = generateSchedules(allBlocks)
    for (const schedule of generated) {
      const existing = schedules.find((item) => item.date === schedule.date)
      if (existing?.edited) continue
      const scheduleId = existing?.id ?? schedule.id
      const record = { ...schedule, id: scheduleId, events: [] }
      const prior = calendarEvents.filter((event) => event.schedule_id === scheduleId)
      const contributions = calendarEventsForSchedule({ ...schedule, id: scheduleId }, prior)
      await localUpsert('daily_schedules', record)
      for (const contribution of contributions) await localUpsert('calendar_events', contribution)
      const desiredIds = new Set(contributions.map((event) => event.id))
      for (const stale of prior.filter((event) => event.module_id === 'shifts' && !desiredIds.has(event.id))) {
        await localDelete('calendar_events', stale.id)
      }
    }
  }

  const deleteBlock = async (id: string) => {
    await localDelete('shift_blocks', id)
  }

  const saveSchedule = async (schedule: DailySchedule) => {
    await localUpsert('daily_schedules', { ...schedule, events: [] })
    for (const [sortOrder, event] of schedule.events.entries()) {
      const existing = calendarEvents.find((item) => item.id === event.id)
      await localUpsert<CalendarEvent>('calendar_events', {
        id: event.id,
        schedule_id: schedule.id,
        date: schedule.date,
        module_id: event.source_module ?? existing?.module_id ?? sourceForEvent(event),
        type: event.type,
        title: event.title,
        start: event.start,
        end: event.end,
        note: event.note,
        day_offset: event.day_offset ?? existing?.day_offset ?? 0,
        sort_order: sortOrder,
        updated_at: event.id === existing?.id ? existing.updated_at : new Date().toISOString(),
      })
    }
  }

  const saveCalendarEvent = (event: CalendarEvent) => localUpsert('calendar_events', event)

  const addCalendarItem = async (
    item: Pick<CalendarEvent, 'date' | 'title' | 'start' | 'end'> & Partial<Pick<CalendarEvent, 'day_offset'>>,
  ) => {
    const schedule = schedules.find((candidate) => candidate.date === item.date) ?? emptyCalendarSchedule(item.date)
    if (!schedules.some((candidate) => candidate.id === schedule.id)) {
      await localUpsert('daily_schedules', schedule)
    }
    return localUpsert<CalendarEvent>('calendar_events', {
      id: crypto.randomUUID(),
      schedule_id: schedule.id,
      date: item.date,
      module_id: 'core',
      type: 'custom',
      title: item.title,
      start: item.start,
      end: item.end,
      day_offset: item.day_offset ?? 0,
      sort_order: 10_000 + Number(item.start.replace(':', '')),
      updated_at: new Date().toISOString(),
    })
  }

  return {
    blocks,
    schedules,
    logs,
    selectedSchedule: schedules.find((item) => item.date === date),
    selectedLog: logs.find((item) => item.date === date),
    saveBlock,
    deleteBlock,
    saveSchedule,
    saveCalendarEvent,
    addCalendarItem,
    deleteCalendarEvent: (id: string) => localDelete('calendar_events', id),
    calendarEvents,
    saveLog: (log: DailyLog) => localUpsert('daily_logs', log),
    loading,
    refresh,
  }
}
