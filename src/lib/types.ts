export type ShiftType = 'UK' | 'APAC' | 'US' | 'TRANSITION'
export type WorkMode = 'WFH' | 'OFFICE'
export type SyncTable = 'shift_blocks' | 'daily_schedules'
export type SyncOperation = 'upsert' | 'delete'
export type LoggingFrequency = 'manual' | 'daily' | 'weekly'
export type ReminderEventType = Exclude<ScheduleEvent['type'], 'custom'>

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
  days_off_weekdays?: number[]
}

export interface ScheduleEvent {
  id: string
  type: 'wake' | 'meal' | 'gym' | 'work' | 'commute' | 'wind_down' | 'sleep' | 'custom'
  title: string
  start: string
  end?: string
  note?: string
  completed?: boolean
  completed_at?: string
}

export interface DailySchedule extends BaseRecord {
  date: string
  shift_type: ShiftType
  work_mode: WorkMode
  events: ScheduleEvent[]
  is_transition: boolean
  is_day_off?: boolean
  transition_from?: Exclude<ShiftType, 'TRANSITION'>
  transition_to?: Exclude<ShiftType, 'TRANSITION'>
  edited: boolean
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
