export type ShiftType = 'UK' | 'APAC' | 'US' | 'TRANSITION'
export type WorkMode = 'WFH' | 'OFFICE'
export type DayType = ShiftType | 'CALENDAR'
export type DayMode = WorkMode | 'PERSONAL'
export type SyncTable = 'shift_blocks' | 'daily_schedules' | 'calendar_events' | 'daily_logs'
export type SyncOperation = 'upsert' | 'delete'
export type LoggingFrequency = 'manual' | 'daily' | 'weekly'
export type ReminderEventType = Exclude<ScheduleEvent['type'], 'custom'>
export type CalendarSource = 'core' | 'shifts' | 'sleep' | 'nutrition' | 'workout'

export interface LoggingRhythm {
  frequency: LoggingFrequency
  reviewDay: number
  reviewTime: string
}

export interface ReminderPreferences {
  enabled: boolean
  leadMinutes: number
  eventTypes: Record<ReminderEventType, boolean>
}

export interface BaseRecord {
  id: string
  updated_at: string
}

export interface ShiftBlock extends BaseRecord {
  start_date: string
  end_date: string
  shift_type: Exclude<ShiftType, 'TRANSITION'>
  office_weekdays: number[]
}

export interface ScheduleEvent {
  id: string
  type: 'wake' | 'meal' | 'gym' | 'work' | 'commute' | 'wind_down' | 'sleep' | 'custom'
  title: string
  start: string
  end?: string
  note?: string
  source_module?: CalendarSource
  day_offset?: number
}

export interface DailySchedule extends BaseRecord {
  date: string
  shift_type: DayType
  work_mode: DayMode
  events: ScheduleEvent[]
  is_transition: boolean
  transition_from?: Exclude<ShiftType, 'TRANSITION'>
  transition_to?: Exclude<ShiftType, 'TRANSITION'>
  edited: boolean
}

export interface CalendarEvent extends BaseRecord {
  schedule_id: string
  date: string
  module_id: CalendarSource
  type: ScheduleEvent['type']
  title: string
  start: string
  end?: string
  note?: string
  day_offset: number
  sort_order: number
}

export interface MealLog {
  logged: boolean
  logged_at?: string
  calories?: number
  protein?: number
}

export interface EventLogEntry {
  event_id: string
  event_type: ScheduleEvent['type']
  title: string
  scheduled_time: string
  logged_time: string
  occurred_at: string
  status: 'done' | 'skipped'
  logged_at: string
}

export interface DailyLog extends BaseRecord {
  date: string
  sleep: {
    bed_time?: string
    wake_time?: string
    quality?: number
  }
  meals: MealLog[]
  workout: {
    done: boolean
    muscle_group?: string
    duration?: number
    completed_at?: string
  }
  event_logs: Record<string, EventLogEntry>
  body_weight?: number
  energy?: number
  fatigue?: number
}

export interface SyncQueueItem {
  id?: number
  table: SyncTable
  operation: SyncOperation
  record_id: string
  payload: BaseRecord | null
  queued_at: string
  attempts: number
  last_error?: string
}

export interface AppMeta {
  key: string
  value: string
}

export const emptyDailyLog = (date: string): DailyLog => ({
  id: crypto.randomUUID(),
  date,
  sleep: {},
  meals: Array.from({ length: 4 }, () => ({ logged: false })),
  workout: { done: false },
  event_logs: {},
  updated_at: new Date().toISOString(),
})
