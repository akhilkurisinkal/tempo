import { addDays, format, isToday, parseISO } from 'date-fns'
import {
  BriefcaseBusiness,
  BedDouble,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Dumbbell,
  Footprints,
  History,
  Pencil,
  Plus,
  Save,
  Sparkles,
  Sun,
  Utensils,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { CustomEventSheet, DayEventPickerSheet, EventQuickLogSheet, WeeklyReviewSheet } from './LoggingSheets'
import { emptyCalendarSchedule, freeTimeSlots, minutesOfDay, timeFromMinutes } from '../lib/calendar'
import { applyEventLog, getEventStatus } from '../lib/eventLogging'
import { schedulesForModules, type TempoModuleState } from '../lib/modules'
import { resolveCurrentPhase, type PhaseState } from '../lib/phase'
import { emptyDailyLog, type CalendarEvent, type DailyLog, type DailySchedule, type ScheduleEvent } from '../lib/types'

const icons: Record<ScheduleEvent['type'], typeof Sun> = {
  wake: Sun, meal: Utensils, gym: Dumbbell, work: BriefcaseBusiness, commute: Footprints,
  wind_down: Sparkles, sleep: BedDouble, custom: Clock3,
}

const colors: Record<string, string> = {
  UK: 'text-uk bg-uk/10', APAC: 'text-apac bg-apac/10', US: 'text-us bg-us/10',
  TRANSITION: 'text-transition bg-transition/10',
}

function durationLabel(minutes?: number) {
  if (minutes === undefined) return ''
  if (minutes === 0) return 'Now'
  return minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes}m`
}

function actionLabel(event: ScheduleEvent) {
  if (event.type === 'wake') return 'Log wake-up'
  if (event.type === 'sleep') return 'Log bedtime'
  if (event.type === 'meal') return `Log ${event.title.toLowerCase()}`
  if (event.type === 'gym') return 'Log workout'
  if (event.type === 'work') return 'Log shift'
  if (event.type === 'wind_down') return 'Log wind-down'
  if (event.type === 'commute') return 'Log commute'
  return 'Log event'
}

export function TodayView({
  date,
  setDate,
  schedule,
  schedules,
  logs,
  log,
  saveLog,
  saveSchedule,
  enabledModules,
  addCalendarItem,
}: {
  date: string
  setDate: (date: string) => void
  schedule?: DailySchedule
  schedules: DailySchedule[]
  logs: DailyLog[]
  log?: DailyLog
  saveLog: (log: DailyLog) => Promise<unknown>
  saveSchedule: (schedule: DailySchedule) => Promise<unknown>
  enabledModules: TempoModuleState
  addCalendarItem: (event: Pick<CalendarEvent, 'date' | 'title' | 'start' | 'end'> & Partial<Pick<CalendarEvent, 'day_offset'>>) => Promise<unknown>
}) {
  const dailyLog = log ?? emptyDailyLog(date)
  const daySchedule = useMemo(() => schedule ?? emptyCalendarSchedule(date), [date, schedule])
  const [editing, setEditing] = useState(false)
  const [draftEvents, setDraftEvents] = useState(daySchedule.events)
  const [loggerTarget, setLoggerTarget] = useState<{ event: ScheduleEvent; date: string }>()
  const [dayPickerOpen, setDayPickerOpen] = useState(false)
  const [weeklyReviewOpen, setWeeklyReviewOpen] = useState(false)
  const [calendarTarget, setCalendarTarget] = useState<{ start: string; end: string; dayOffset: number }>()
  const liveDate = isToday(parseISO(date))
  const moduleSchedules = useMemo(() => schedulesForModules(schedules, enabledModules), [enabledModules, schedules])
  const moduleSchedule = moduleSchedules.find((item) => item.id === daySchedule.id) ?? daySchedule
  const freeSlots = useMemo(() => freeTimeSlots(moduleSchedule?.events ?? []), [moduleSchedule])
  const timelineItems = useMemo(() => [
    ...(moduleSchedule?.events ?? []).map((event) => ({
      kind: 'event' as const,
      position: (event.day_offset ?? 0) * 1440 + minutesOfDay(event.start),
      event,
    })),
    ...freeSlots.map((slot) => ({ kind: 'free' as const, position: slot.startMinutes, slot })),
  ].sort((a, b) => a.position - b.position), [freeSlots, moduleSchedule])
  const phase: PhaseState = useMemo(
    () => liveDate
      ? resolveCurrentPhase(moduleSchedules)
      : { current: undefined, next: moduleSchedule?.events[0], minutes: 0 },
    [liveDate, moduleSchedule, moduleSchedules],
  )
  const focusEvent = phase.current ?? phase.next
  const activeSourceSchedule = phase.current
    ? schedules.find((item) => item.events.some((event) => event.id === phase.current?.id))
    : undefined
  const activeLog = activeSourceSchedule
    ? logs.find((item) => item.date === activeSourceSchedule.date)
    : dailyLog
  const activeStatus = phase.current ? getEventStatus(activeLog, phase.current, activeSourceSchedule) : undefined

  useEffect(() => {
    setDraftEvents(daySchedule.events)
    setEditing(false)
  }, [daySchedule])

  const changeDate = (amount: number) => setDate(format(addDays(parseISO(date), amount), 'yyyy-MM-dd'))
  const scrollToTimeline = () => document.getElementById('daily-timeline')?.scrollIntoView({ behavior: 'smooth' })
  const openNewItem = () => {
    const start = liveDate ? format(new Date(), 'HH:mm') : '09:00'
    setCalendarTarget({ start, end: timeFromMinutes(minutesOfDay(start) + 60), dayOffset: 0 })
  }
  const saveEventEntry = async (targetDate: string, event: ScheduleEvent, time: string, status: 'done' | 'skipped') => {
    const targetLog = logs.find((item) => item.date === targetDate) ?? emptyDailyLog(targetDate)
    const sourceSchedule = schedules.find((item) => item.events.some((candidate) => candidate.id === event.id))
    await saveLog(applyEventLog(targetLog, event, sourceSchedule, time, status))
  }
  const existingEventTime = (event: ScheduleEvent, targetDate: string) => {
    const targetLog = logs.find((item) => item.date === targetDate)
    const direct = targetLog?.event_logs?.[event.id]?.logged_time
    if (direct) return direct
    if (event.type === 'wake') return targetLog?.sleep.wake_time
    if (event.type === 'sleep') return targetLog?.sleep.bed_time
    if (event.type === 'gym') return targetLog?.workout.completed_at
    const source = schedules.find((item) => item.events.some((candidate) => candidate.id === event.id))
    const mealIndex = source?.events.filter((candidate) => candidate.type === 'meal').findIndex((candidate) => candidate.id === event.id) ?? -1
    return mealIndex >= 0 ? targetLog?.meals[mealIndex]?.logged_at : undefined
  }

  return (
    <div className="fade-in mx-auto max-w-6xl px-4 sm:px-5 lg:px-10 lg:pt-8">
      <div className="flex items-end justify-between">
        <div>
          <div className="eyebrow">{isToday(parseISO(date)) ? 'Today' : format(parseISO(date), 'EEEE')}</div>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight lg:text-3xl">{format(parseISO(date), 'd MMMM')}</h1>
        </div>
        <div className="flex items-center gap-1 rounded-xl border border-line bg-panel p-1">
          <button aria-label="Previous day" onClick={() => changeDate(-1)} className="rounded-lg p-2 text-muted hover:bg-panel-2 hover:text-white"><ChevronLeft size={18} /></button>
          <button onClick={() => setDate(format(new Date(), 'yyyy-MM-dd'))} className="px-2 text-xs font-medium text-muted">Today</button>
          <button aria-label="Next day" onClick={() => changeDate(1)} className="rounded-lg p-2 text-muted hover:bg-panel-2 hover:text-white"><ChevronRight size={18} /></button>
        </div>
      </div>

      <section className="relative mt-6 overflow-hidden rounded-[1.5rem] border border-[#35432c] bg-[#172019] p-6 lg:p-8">
        <div className="absolute -right-20 -top-28 size-72 rounded-full bg-mint/10 blur-3xl" />
        <div className="relative min-w-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {daySchedule.shift_type === 'CALENDAR'
                ? <span className="rounded-full bg-mint/10 px-2.5 py-1 text-[10px] font-bold tracking-wider text-mint">TEMPO CALENDAR</span>
                : <><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold tracking-wider ${colors[daySchedule.shift_type]}`}>{daySchedule.shift_type}</span><span className="rounded-full border border-white/10 px-2.5 py-1 text-[10px] font-medium text-muted">{daySchedule.work_mode}</span></>}
              {daySchedule.edited && daySchedule.shift_type !== 'CALENDAR' && <span className="text-[10px] text-muted">Edited</span>}
            </div>
            <p className="mt-7 text-xs font-medium uppercase tracking-[.15em] text-mint/70">{!liveDate ? 'Daily brief' : phase.current ? 'Current phase' : phase.next ? 'Up next' : 'Daily brief'}</p>
            <h2 className="mt-2 break-words text-3xl font-semibold tracking-[-.04em] text-white sm:text-4xl lg:text-5xl">{focusEvent?.title ?? 'Plan the day'}</h2>
            <div className="mt-4 flex items-center gap-2 text-sm text-[#aeb9b0]">
              {phase.current && phase.next ? <><Clock3 size={15} /><span>Next: {phase.next.title} in <strong className="font-semibold text-white">{phase.minutes >= 60 ? `${Math.floor(phase.minutes / 60)}h ${phase.minutes % 60}m` : `${phase.minutes}m`}</strong></span></> : phase.next ? <><Clock3 size={15} /><span>At {phase.next.start} · <strong className="font-semibold text-white">{phase.minutes >= 60 ? `${Math.floor(phase.minutes / 60)}h ${phase.minutes % 60}m` : `${phase.minutes}m`}</strong> away</span></> : <span>{daySchedule.events.length ? 'Your calendar is saved on this device.' : 'This day is open. Add anything you want.'}</span>}
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              {phase.current && <button onClick={() => setLoggerTarget({ event: phase.current!, date: activeSourceSchedule?.date ?? date })} className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold ${activeStatus ? 'border border-mint/25 bg-mint/10 text-mint' : 'bg-mint text-ink'}`}>{activeStatus ? <Check size={14} /> : <Plus size={14} />}{activeStatus ? 'Edit current log' : actionLabel(phase.current)}</button>}
              {!focusEvent && <button onClick={openNewItem} className="flex items-center gap-2 rounded-xl bg-mint px-4 py-2.5 text-xs font-semibold text-ink"><Plus size={14} />Add calendar item</button>}
            </div>
            {(phase.next || phase.nextSleep) && (
              <div className="mt-6 rounded-2xl border border-white/10 bg-black/15 p-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="min-w-0">
                    <div className="eyebrow !text-mint/60">Next event</div>
                    {phase.next ? <><div className="mt-2 truncate text-sm font-medium">{phase.next.title}</div><div className="tabular mt-1 text-xs text-muted">{phase.next.start} · {durationLabel(phase.minutes)}</div></> : <div className="mt-2 text-xs text-muted">Day complete</div>}
                  </div>
                  <div className="min-w-0 border-l border-white/10 pl-3">
                    <div className="eyebrow !text-[#aeb7ff]">Sleep target</div>
                    {phase.nextSleep ? <><div className="tabular mt-2 text-sm font-medium">{phase.nextSleep.start}</div><div className="mt-1 text-xs text-muted">{phase.minutesToSleep === 0 ? 'Sleeping now' : `In ${durationLabel(phase.minutesToSleep)}`}</div></> : <div className="mt-2 text-xs text-muted">Not scheduled</div>}
                  </div>
                </div>
                <div className="mt-4 flex gap-2 border-t border-white/10 pt-3">
                  <button onClick={scrollToTimeline} className="flex flex-1 items-center justify-center rounded-xl border border-white/10 px-4 py-2.5 text-xs font-medium text-[#c5cec7] sm:flex-none">Timeline</button>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="mt-6 min-w-0">
        <section id="daily-timeline" className="card min-w-0 scroll-mt-5 overflow-hidden">
          <div className="border-b border-line bg-gradient-to-br from-[#19211a] to-panel px-4 py-5 sm:px-6">
            <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl border border-mint/20 bg-mint/10 text-mint"><CalendarPlus size={19} /></span>
                <div className="min-w-0 flex-1"><div className="eyebrow">Tempo calendar</div><h2 className="mt-2 text-lg font-semibold">Run of day</h2></div>
              </div>
              <button onClick={openNewItem} className="group flex w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-mint/30 bg-mint/10 px-3 py-2.5 text-xs font-semibold text-mint transition hover:bg-mint hover:text-ink sm:w-auto">
                <span className="grid size-5 place-items-center rounded-full bg-mint text-ink transition group-hover:bg-ink group-hover:text-mint"><Plus size={13} strokeWidth={2.5} /></span>
                New item
              </button>
            </div>
            {moduleSchedule.events.length > 0 && <div className="mt-4 flex items-center justify-between border-t border-white/5 pt-3">
              <span className="text-[10px] text-muted">{moduleSchedule.events.length} {moduleSchedule.events.length === 1 ? 'item' : 'items'} scheduled</span>
              <div className="flex gap-1">
                <button onClick={() => setDayPickerOpen(true)} className="flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-[10px] font-medium text-muted hover:bg-white/5 hover:text-white"><History size={13} />Log</button>
                <button onClick={() => { setDraftEvents(daySchedule.events); setEditing(!editing) }} className="flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-[10px] font-medium text-muted hover:bg-white/5 hover:text-white"><Pencil size={13} />{editing ? 'Cancel' : 'Edit'}</button>
              </div>
            </div>}
          </div>
          <div className="p-4 sm:p-6">
          <div className="space-y-1">
            {editing ? draftEvents.map((item, index) => {
              const Icon = icons[item.type]
              return <div key={item.id} className="timeline-line relative grid min-w-0 grid-cols-[2rem_3.25rem_minmax(0,1fr)] items-start gap-1.5 pb-5 sm:grid-cols-[2.5rem_3.9rem_minmax(0,1fr)] sm:gap-2">
                <div className="relative z-10 grid size-8 place-items-center rounded-lg border border-line bg-panel-2 text-muted sm:size-10 sm:rounded-xl"><Icon size={16} /></div>
                <input aria-label={`${item.title} time`} type="time" value={item.start} onChange={(e) => setDraftEvents((events) => events.map((event, i) => i === index ? { ...event, start: e.target.value } : event))} className="mt-0.5 w-full !px-1.5 !py-2 text-xs" />
                <div className="min-w-0 pt-0.5"><input aria-label="Event title" value={item.title} onChange={(e) => setDraftEvents((events) => events.map((event, i) => i === index ? { ...event, title: e.target.value } : event))} className="min-w-0 w-full !py-2 text-sm" /></div>
              </div>
            }) : timelineItems.map((item) => {
              if (item.kind === 'free') {
                return <div key={item.slot.id} className="timeline-line relative grid min-w-0 grid-cols-[2rem_3.25rem_minmax(0,1fr)_2rem] items-start gap-1.5 pb-5 sm:grid-cols-[2.5rem_3.9rem_minmax(0,1fr)_auto] sm:gap-2">
                  <div className="relative z-10 grid size-8 place-items-center rounded-lg border border-dashed border-mint/30 bg-mint/5 text-mint sm:size-10 sm:rounded-xl"><Clock3 size={16} /></div>
                  <span className="tabular pt-2.5 text-xs font-medium text-mint/80">{item.slot.start}</span>
                  <div className="min-w-0 pt-1.5"><div className="text-sm font-medium text-mint">Free time</div><div className="mt-1 break-words text-xs text-muted">{item.slot.end} · {durationLabel(item.slot.duration)} available{item.slot.dayOffset > 0 ? ' · next day' : ''}</div></div>
                  <button aria-label={`Add custom event at ${item.slot.start}`} onClick={() => setCalendarTarget({ start: item.slot.start, end: item.slot.end, dayOffset: item.slot.dayOffset })} className="mt-1.5 grid size-8 place-items-center rounded-lg border border-mint/25 bg-mint/10 text-mint"><Plus size={14} /></button>
                </div>
              }
              const event = item.event
              const Icon = icons[event.type]
              const status = getEventStatus(dailyLog, event, daySchedule)
              return <div key={event.id} className="timeline-line relative grid min-w-0 grid-cols-[2rem_3.25rem_minmax(0,1fr)_2rem] items-start gap-1.5 pb-5 sm:grid-cols-[2.5rem_3.9rem_minmax(0,1fr)_auto] sm:gap-2">
                <div className={`relative z-10 grid size-8 place-items-center rounded-lg sm:size-10 sm:rounded-xl ${phase.current?.id === event.id ? 'bg-mint text-ink' : 'border border-line bg-panel-2 text-muted'}`}><Icon size={16} /></div>
                <span className="tabular pt-2.5 text-xs font-medium text-muted">{event.start}{(event.day_offset ?? 0) > 0 && <span className="ml-1 text-[8px] text-us">+1</span>}</span>
                <div className="min-w-0 pt-1.5"><div className="break-words text-sm font-medium">{event.title}</div>{event.end && <div className="mt-1 text-xs text-muted">Until {event.end}</div>}</div>
                <button aria-label={`${status ? 'Edit log for' : 'Log'} ${event.title}`} onClick={() => setLoggerTarget({ event, date })} className={`mt-1.5 grid size-8 place-items-center rounded-lg border ${status === 'done' ? 'border-mint/25 bg-mint/10 text-mint' : status === 'skipped' ? 'border-line bg-white/5 text-muted' : 'border-line text-muted'}`}>{status === 'done' ? <Check size={14} /> : status === 'skipped' ? <span className="text-sm">–</span> : <Plus size={14} />}</button>
              </div>
            })}
            {!editing && timelineItems.length === 0 && <button onClick={openNewItem} className="group flex w-full flex-col items-center rounded-2xl border border-dashed border-line bg-white/[.015] p-8 text-center text-muted transition hover:border-mint/30 hover:bg-mint/[.03] hover:text-mint"><span className="grid size-10 place-items-center rounded-full border border-line bg-panel-2 transition group-hover:border-mint/30"><Plus size={18} /></span><span className="mt-3 text-sm font-medium">Start your day</span><span className="mt-1 text-xs">Add an appointment, task, or personal event</span></button>}
          </div>
          {editing && <button onClick={() => { void saveSchedule({ ...daySchedule, events: draftEvents, edited: true, updated_at: new Date().toISOString() }); setEditing(false) }} className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-mint py-3 text-sm font-semibold text-ink"><Save size={16} />Save day locally</button>}
          </div>
        </section>

      </div>
      {calendarTarget && <CustomEventSheet
        date={date}
        initialStart={calendarTarget.start}
        initialEnd={calendarTarget.end}
        onClose={() => setCalendarTarget(undefined)}
        onSave={async (title, start, end) => {
          await addCalendarItem({
            date,
            title,
            start,
            end,
            day_offset: calendarTarget.dayOffset,
          })
          setCalendarTarget(undefined)
        }}
      />}
      {loggerTarget && <EventQuickLogSheet
        event={loggerTarget.event}
        date={loggerTarget.date}
        existingTime={existingEventTime(loggerTarget.event, loggerTarget.date)}
        onClose={() => setLoggerTarget(undefined)}
        onSave={async (time, status) => {
          await saveEventEntry(loggerTarget.date, loggerTarget.event, time, status)
          setLoggerTarget(undefined)
        }}
      />}
      {dayPickerOpen && <DayEventPickerSheet
        date={date}
        schedule={moduleSchedule}
        log={log}
        onClose={() => setDayPickerOpen(false)}
        onSelect={(event) => {
          setDayPickerOpen(false)
          setLoggerTarget({ event, date })
        }}
        onWeeklyReview={() => {
          setDayPickerOpen(false)
          setWeeklyReviewOpen(true)
        }}
      />}
      {weeklyReviewOpen && <WeeklyReviewSheet
        anchorDate={date}
        schedules={moduleSchedules}
        logs={logs}
        onClose={() => setWeeklyReviewOpen(false)}
        onSaveEntry={(targetDate, event, time, status) => saveEventEntry(targetDate, event, time, status).then(() => undefined)}
      />}
    </div>
  )
}
