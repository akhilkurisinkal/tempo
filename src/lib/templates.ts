import {
  addDays,
  differenceInCalendarDays,
  eachDayOfInterval,
  format,
  getDay,
  parseISO,
  subDays,
} from 'date-fns'
import type { DailySchedule, ScheduleEvent, ShiftBlock, ShiftType, WorkMode } from './types'

type CoreShift = Exclude<ShiftType, 'TRANSITION'>

const event = (
  type: ScheduleEvent['type'],
  title: string,
  start: string,
  end?: string,
  note?: string,
): ScheduleEvent => ({ id: crypto.randomUUID(), type, title, start, end, note })

const templates: Record<CoreShift, Record<WorkMode, () => ScheduleEvent[]>> = {
  UK: {
    WFH: () => [
      event('wake', 'Wake', '09:30', '10:00'),
      event('meal', 'Meal 1', '10:30'),
      event('gym', 'Hypertrophy training', '11:15', '12:30'),
      event('meal', 'Meal 2', '13:00'),
      event('work', 'UK shift', '13:30', '23:00'),
      event('meal', 'Meal 3', '17:30', '18:00'),
      event('meal', 'Meal 4', '21:00'),
      event('wind_down', 'Wind-down', '23:00', '00:30'),
      event('sleep', 'Sleep', '02:00'),
    ],
    OFFICE: () => [
      event('wake', 'Wake', '09:30', '10:00'),
      event('meal', 'Meal 1', '10:30'),
      event('gym', 'Focused training', '11:00', '11:45', '45-minute office-day cap'),
      event('meal', 'Meal 2 · pre-commute', '11:45'),
      event('commute', 'Commute to office', '12:00', '13:30'),
      event('work', 'UK shift · office', '13:30', '23:00'),
      event('meal', 'Meal 3', '17:30', '18:00'),
      event('meal', 'Meal 4', '21:00'),
      event('commute', 'Commute home', '23:00', '00:30'),
      event('sleep', 'Sleep', '02:00'),
    ],
  },
  APAC: {
    WFH: () => [
      event('wake', 'Wake', '05:00', '05:30'),
      event('work', 'APAC shift', '06:00', '15:30'),
      event('meal', 'Meal 1', '08:00'),
      event('meal', 'Meal 2', '12:00', '12:30'),
      event('gym', 'Hypertrophy training', '16:00', '17:00'),
      event('meal', 'Meal 3', '17:30', '18:00'),
      event('meal', 'Meal 4', '20:30'),
      event('wind_down', 'Blackout wind-down', '21:00'),
      event('sleep', 'Sleep', '21:30', '22:00'),
    ],
    OFFICE: () => [
      event('wake', 'Wake', '03:45', '04:00'),
      event('commute', 'Commute to office', '04:30', '06:00'),
      event('work', 'APAC shift · office', '06:00', '15:30'),
      event('meal', 'Meal 1', '08:00'),
      event('meal', 'Meal 2', '12:00', '12:30'),
      event('commute', 'Commute home', '15:30', '17:00'),
      event('meal', 'Meal 3', '17:15'),
      event('meal', 'Meal 4', '20:00'),
      event('wind_down', 'Blackout wind-down', '20:30'),
      event('sleep', 'Sleep', '21:00'),
    ],
  },
  US: {
    WFH: () => [
      event('wake', 'Wake', '15:30', '16:00'),
      event('meal', 'Meal 1', '16:30'),
      event('gym', 'Hypertrophy training', '17:30', '18:45'),
      event('meal', 'Meal 2', '19:15'),
      event('work', 'US shift', '21:30', '07:00'),
      event('meal', 'Meal 3', '00:30'),
      event('meal', 'Meal 4', '04:30', '05:00'),
      event('wind_down', 'Blackout wind-down', '07:00', '07:45'),
      event('sleep', 'Sleep', '08:00', '08:30'),
    ],
    OFFICE: () => [],
  },
}

export function templateFor(shift: CoreShift, mode: WorkMode) {
  return templates[shift][shift === 'US' ? 'WFH' : mode]()
}

const sleepTargets: Record<CoreShift, { wake: number; sleep: number }> = {
  APAC: { wake: 5 * 60 + 15, sleep: 21 * 60 + 45 },
  UK: { wake: 9 * 60 + 45, sleep: 26 * 60 },
  US: { wake: 15 * 60 + 45, sleep: 32 * 60 + 15 },
}

const minuteTime = (minutes: number) => {
  const normalized = ((minutes % 1440) + 1440) % 1440
  return `${String(Math.floor(normalized / 60)).padStart(2, '0')}:${String(normalized % 60).padStart(2, '0')}`
}

function transitionSchedule(
  date: string,
  from: CoreShift,
  to: CoreShift,
  index: number,
  total: number,
): DailySchedule {
  const progress = (index + 1) / (total + 1)
  const lerp = (a: number, b: number) => Math.round(a + (b - a) * progress)
  const wake = lerp(sleepTargets[from].wake, sleepTargets[to].wake)
  const sleep = lerp(sleepTargets[from].sleep, sleepTargets[to].sleep)
  const mealGap = Math.round((sleep - wake + (sleep <= wake ? 1440 : 0)) / 5)
  const mealTimes = [1, 2, 3, 4].map((meal) => minuteTime(wake + mealGap * meal))
  const events = [
    event('wake', 'Transition wake', minuteTime(wake)),
    ...mealTimes.map((time, i) => event('meal', `Meal ${i + 1}`, time)),
    event('wind_down', 'Low-light wind-down', minuteTime(sleep - 45)),
    event('sleep', 'Transition sleep', minuteTime(sleep)),
  ].sort((a, b) => a.start.localeCompare(b.start))
  return {
    id: crypto.randomUUID(),
    date,
    shift_type: 'TRANSITION',
    work_mode: 'WFH',
    events,
    is_transition: true,
    transition_from: from,
    transition_to: to,
    edited: false,
    updated_at: new Date().toISOString(),
  }
}

export function generateSchedules(blocks: ShiftBlock[]): DailySchedule[] {
  const sorted = [...blocks].sort((a, b) => a.start_date.localeCompare(b.start_date))
  const schedules: DailySchedule[] = []

  sorted.forEach((block, blockIndex) => {
    const previous = sorted[blockIndex - 1]
    if (previous && previous.shift_type !== block.shift_type) {
      const availableGap = differenceInCalendarDays(parseISO(block.start_date), parseISO(previous.end_date)) - 1
      const transitionCount = Math.min(3, Math.max(0, availableGap))
      for (let i = 0; i < transitionCount; i += 1) {
        const date = format(subDays(parseISO(block.start_date), transitionCount - i), 'yyyy-MM-dd')
        schedules.push(transitionSchedule(date, previous.shift_type, block.shift_type, i, transitionCount))
      }
    }

    eachDayOfInterval({ start: parseISO(block.start_date), end: parseISO(block.end_date) }).forEach((day) => {
      const date = format(day, 'yyyy-MM-dd')
      const isDayOff = (block.days_off_weekdays ?? []).includes(getDay(day))
      const mode: WorkMode =
        !isDayOff && block.shift_type !== 'US' && block.office_weekdays.includes(getDay(day)) ? 'OFFICE' : 'WFH'
      const events = templateFor(block.shift_type, mode)
      schedules.push({
        id: crypto.randomUUID(),
        date,
        shift_type: block.shift_type,
        work_mode: mode,
        events: isDayOff
          ? events.filter((item) => item.type !== 'work' && item.type !== 'commute')
          : events,
        is_transition: false,
        is_day_off: isDayOff,
        edited: false,
        updated_at: new Date().toISOString(),
      })
    })
  })

  return schedules.sort((a, b) => a.date.localeCompare(b.date))
}

export function previewTransition(from: CoreShift, to: CoreShift, startDate: string) {
  return [0, 1, 2].map((i) =>
    transitionSchedule(format(addDays(parseISO(startDate), i), 'yyyy-MM-dd'), from, to, i, 3),
  )
}
