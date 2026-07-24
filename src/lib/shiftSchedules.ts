import { eachDayOfInterval, format, getDay, parseISO } from 'date-fns'
import type { DailySchedule, ScheduleEvent, ShiftBlock, ShiftType, WorkMode } from './types'

type CoreShift = Exclude<ShiftType, 'TRANSITION'>

const event = (
  type: 'work' | 'commute',
  title: string,
  start: string,
  end: string,
): ScheduleEvent => ({ id: crypto.randomUUID(), type, title, start, end, source_module: 'shifts' })

export function shiftEventsFor(shift: CoreShift, mode: WorkMode): ScheduleEvent[] {
  if (shift === 'UK') {
    return mode === 'OFFICE'
      ? [
          event('commute', 'Commute to office', '12:00', '13:30'),
          event('work', 'UK shift · office', '13:30', '23:00'),
          event('commute', 'Commute home', '23:00', '00:30'),
        ]
      : [event('work', 'UK shift', '13:30', '23:00')]
  }
  if (shift === 'APAC') {
    return mode === 'OFFICE'
      ? [
          event('commute', 'Commute to office', '04:30', '06:00'),
          event('work', 'APAC shift · office', '06:00', '15:30'),
          event('commute', 'Commute home', '15:30', '17:00'),
        ]
      : [event('work', 'APAC shift', '06:00', '15:30')]
  }
  return [event('work', 'US shift', '21:30', '07:00')]
}

export function generateSchedules(blocks: ShiftBlock[]): DailySchedule[] {
  const schedules: DailySchedule[] = []
  for (const block of [...blocks].sort((a, b) => a.start_date.localeCompare(b.start_date))) {
    for (const day of eachDayOfInterval({ start: parseISO(block.start_date), end: parseISO(block.end_date) })) {
      const date = format(day, 'yyyy-MM-dd')
      const mode: WorkMode =
        block.shift_type !== 'US' && block.office_weekdays.includes(getDay(day)) ? 'OFFICE' : 'WFH'
      schedules.push({
        id: crypto.randomUUID(),
        date,
        shift_type: block.shift_type,
        work_mode: mode,
        events: shiftEventsFor(block.shift_type, mode),
        is_transition: false,
        edited: false,
        updated_at: new Date().toISOString(),
      })
    }
  }
  return schedules.sort((a, b) => a.date.localeCompare(b.date))
}
