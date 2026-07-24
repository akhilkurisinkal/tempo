import {
  addDays,
  format,
  isToday,
  parseISO,
} from 'date-fns'
import {
  AlarmClock,
  BatteryMedium,
  BedDouble,
  Beef,
  BriefcaseBusiness,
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
import { useMemo, useState } from 'react'
import { DayEventPickerSheet, EventQuickLogSheet, WeeklyReviewSheet } from './LoggingSheets'
import { applyEventLog, getEventStatus } from '../lib/eventLogging'
import { resolveCurrentPhase, type PhaseState } from '../lib/phase'
import { emptyDailyLog, type DailyLog, type DailySchedule, type ScheduleEvent } from '../lib/types'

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
  goToPlan,
}: {
  date: string
  setDate: (date: string) => void
  schedule?: DailySchedule
  schedules: DailySchedule[]
  logs: DailyLog[]
  log?: DailyLog
  saveLog: (log: DailyLog) => Promise<unknown>
  saveSchedule: (schedule: DailySchedule) => Promise<unknown>
  goToPlan: () => void
}) {
  const dailyLog = log ?? emptyDailyLog(date)
  const [editing, setEditing] = useState(false)
  const [draftEvents, setDraftEvents] = useState(schedule?.events ?? [])
  const [loggerTarget, setLoggerTarget] = useState<{ event: ScheduleEvent; date: string }>()
  const [dayPickerOpen, setDayPickerOpen] = useState(false)
  const [weeklyReviewOpen, setWeeklyReviewOpen] = useState(false)
  const liveDate = isToday(parseISO(date))
  const phase: PhaseState = useMemo(
    () => liveDate
      ? resolveCurrentPhase(schedules)
      : { current: undefined, next: schedule?.events[0], minutes: 0 },
    [liveDate, schedule, schedules],
  )
  const completed = dailyLog.meals.filter((meal) => meal.logged).length + Number(dailyLog.workout.done)
  const completion = Math.round((completed / 5) * 100)
  const focusEvent = phase.current ?? phase.next
  const activeSourceSchedule = phase.current
    ? schedules.find((item) => item.events.some((event) => event.id === phase.current?.id))
    : undefined
  const activeLog = activeSourceSchedule
    ? logs.find((item) => item.date === activeSourceSchedule.date)
    : dailyLog
  const activeStatus = phase.current ? getEventStatus(activeLog, phase.current, activeSourceSchedule) : undefined

  const updateLog = (next: DailyLog) => void saveLog({ ...next, updated_at: new Date().toISOString() })
  const changeDate = (amount: number) => setDate(format(addDays(parseISO(date), amount), 'yyyy-MM-dd'))
  const scrollToTimeline = () => document.getElementById('daily-timeline')?.scrollIntoView({ behavior: 'smooth' })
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

  if (!schedule) {
    return (
      <div className="mx-auto max-w-6xl px-5 pt-8 lg:px-10 lg:pt-10">
        <div className="mx-auto max-w-xl card p-7 text-center lg:p-10">
          <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-mint/10 text-mint"><AlarmClock size={26} /></div>
          <div className="eyebrow mt-6">Ready when you are</div>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">Map your first shift block</h1>
          <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-muted">Choose a date range and shift. Tempo will build every day locally, including office days and transition buffers.</p>
          <button onClick={goToPlan} className="mt-7 inline-flex items-center gap-2 rounded-xl bg-mint px-5 py-3 text-sm font-semibold text-ink"><Plus size={17} />Add shift block</button>
        </div>
      </div>
    )
  }

  return (
    <div className="fade-in mx-auto max-w-6xl px-5 lg:px-10 lg:pt-8">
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
        <div className="relative grid gap-7 md:grid-cols-[1fr_auto] md:items-end">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold tracking-wider ${colors[schedule.shift_type]}`}>{schedule.shift_type}</span>
              <span className="rounded-full border border-white/10 px-2.5 py-1 text-[10px] font-medium text-muted">{schedule.work_mode}</span>
              {schedule.edited && <span className="text-[10px] text-muted">Edited</span>}
            </div>
            <p className="mt-7 text-xs font-medium uppercase tracking-[.15em] text-mint/70">{!liveDate ? 'Daily brief' : phase.current ? 'Current phase' : phase.next ? 'Up next' : 'Daily brief'}</p>
            <h2 className="mt-2 text-4xl font-semibold tracking-[-.04em] text-white lg:text-5xl">{focusEvent?.title ?? 'Plan the day'}</h2>
            <div className="mt-4 flex items-center gap-2 text-sm text-[#aeb9b0]">
              {phase.current && phase.next ? <><Clock3 size={15} /><span>Next: {phase.next.title} in <strong className="font-semibold text-white">{phase.minutes >= 60 ? `${Math.floor(phase.minutes / 60)}h ${phase.minutes % 60}m` : `${phase.minutes}m`}</strong></span></> : phase.next ? <><Clock3 size={15} /><span>At {phase.next.start} · <strong className="font-semibold text-white">{phase.minutes >= 60 ? `${Math.floor(phase.minutes / 60)}h ${phase.minutes % 60}m` : `${phase.minutes}m`}</strong> away</span></> : <span>Your schedule is saved on this device.</span>}
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              {phase.current && <button onClick={() => setLoggerTarget({ event: phase.current!, date: activeSourceSchedule?.date ?? date })} className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold ${activeStatus ? 'border border-mint/25 bg-mint/10 text-mint' : 'bg-mint text-ink'}`}>{activeStatus ? <Check size={14} /> : <Plus size={14} />}{activeStatus ? 'Edit current log' : actionLabel(phase.current)}</button>}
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
          <div className="flex items-center gap-4 md:flex-col md:items-end">
            <div className="relative grid size-20 place-items-center">
              <svg className="absolute inset-0 size-20"><circle cx="40" cy="40" r="34" fill="none" stroke="#ffffff12" strokeWidth="6" /><circle className="progress-ring" cx="40" cy="40" r="34" fill="none" stroke="#b8f66b" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${completion * 2.136} 214`} /></svg>
              <span className="tabular text-lg font-semibold">{completion}%</span>
            </div>
            <span className="text-xs text-muted">Daily adherence</span>
          </div>
        </div>
      </section>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.35fr_.85fr]">
        <section id="daily-timeline" className="card scroll-mt-5 p-5 lg:p-6">
          <div className="flex items-center justify-between">
            <div><div className="eyebrow">Run of day</div><h2 className="mt-2 text-lg font-semibold">Timeline</h2></div>
            <div className="flex gap-2">
              <button onClick={() => setDayPickerOpen(true)} className="flex items-center gap-2 rounded-lg bg-mint px-3 py-2 text-xs font-semibold text-ink"><History size={14} />Log event</button>
              <button onClick={() => { setDraftEvents(schedule.events); setEditing(!editing) }} className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-xs text-muted hover:text-white"><Pencil size={14} />Edit</button>
            </div>
          </div>
          <div className="mt-6 space-y-1">
            {(editing ? draftEvents : schedule.events).map((item, index) => {
              const Icon = icons[item.type]
              const status = getEventStatus(dailyLog, item, schedule)
              return (
                <div key={item.id} className="timeline-line relative grid grid-cols-[2.5rem_3.9rem_1fr_auto] items-start gap-2 pb-5">
                  <div className={`relative z-10 grid size-10 place-items-center rounded-xl ${phase.current?.id === item.id ? 'bg-mint text-ink' : 'border border-line bg-panel-2 text-muted'}`}><Icon size={17} /></div>
                  {editing ? <input aria-label={`${item.title} time`} type="time" value={item.start} onChange={(e) => setDraftEvents((events) => events.map((event, i) => i === index ? { ...event, start: e.target.value } : event))} className="mt-0.5 w-full !px-1.5 !py-2 text-xs" /> : <span className="tabular pt-2.5 text-xs font-medium text-muted">{item.start}</span>}
                  <div className="pt-1.5">
                    {editing ? <input aria-label="Event title" value={item.title} onChange={(e) => setDraftEvents((events) => events.map((event, i) => i === index ? { ...event, title: e.target.value } : event))} className="w-full !py-2 text-sm" /> : <>
                      <div className="text-sm font-medium">{item.title}</div>
                      {item.end && <div className="mt-1 text-xs text-muted">Until {item.end}</div>}
                    </>}
                  </div>
                  {!editing && <button aria-label={`${status ? 'Edit log for' : 'Log'} ${item.title}`} onClick={() => setLoggerTarget({ event: item, date })} className={`mt-1.5 grid size-8 place-items-center rounded-lg border ${status === 'done' ? 'border-mint/25 bg-mint/10 text-mint' : status === 'skipped' ? 'border-line bg-white/5 text-muted' : 'border-line text-muted'}`}>{status === 'done' ? <Check size={14} /> : status === 'skipped' ? <span className="text-sm">–</span> : <Plus size={14} />}</button>}
                </div>
              )
            })}
          </div>
          {editing && <button onClick={() => { void saveSchedule({ ...schedule, events: draftEvents, edited: true, updated_at: new Date().toISOString() }); setEditing(false) }} className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-mint py-3 text-sm font-semibold text-ink"><Save size={16} />Save day locally</button>}
        </section>

        <div className="space-y-6">
          <section className="card p-5 lg:p-6">
            <div className="eyebrow">Fuel</div><h2 className="mt-2 text-lg font-semibold">Four-meal target</h2>
            <div className="mt-5 space-y-2">
              {dailyLog.meals.map((meal, index) => (
                <div key={index} className={`rounded-xl border p-3 transition ${meal.logged ? 'border-mint/30 bg-mint/8' : 'border-line bg-panel-2'}`}>
                  <button aria-label={`Meal ${index + 1} ${meal.logged ? 'Logged' : 'Tap to log'}`} onClick={() => { const meals = dailyLog.meals.map((item, i) => i === index ? { ...item, logged: !item.logged } : item); updateLog({ ...dailyLog, meals }) }} className="flex w-full items-center justify-between text-sm">
                    <span className="flex items-center gap-3"><span className={`grid size-7 place-items-center rounded-lg ${meal.logged ? 'bg-mint text-ink' : 'bg-[#20282e] text-muted'}`}>{meal.logged ? <Check size={15} /> : <Beef size={14} />}</span>Meal {index + 1}</span>
                    <span className="text-xs text-muted">{meal.logged ? 'Logged' : 'Tap to log'}</span>
                  </button>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <label className="text-[10px] text-muted">Calories<input aria-label={`Meal ${index + 1} calories`} type="number" inputMode="numeric" placeholder="kcal" value={meal.calories ?? ''} onChange={(event) => { const calories = event.target.value ? Number(event.target.value) : undefined; const meals = dailyLog.meals.map((item, i) => i === index ? { ...item, calories } : item); updateLog({ ...dailyLog, meals }) }} className="mt-1 w-full !px-2.5 !py-2 text-xs" /></label>
                    <label className="text-[10px] text-muted">Protein<input aria-label={`Meal ${index + 1} protein`} type="number" inputMode="numeric" placeholder="grams" value={meal.protein ?? ''} onChange={(event) => { const protein = event.target.value ? Number(event.target.value) : undefined; const meals = dailyLog.meals.map((item, i) => i === index ? { ...item, protein } : item); updateLog({ ...dailyLog, meals }) }} className="mt-1 w-full !px-2.5 !py-2 text-xs" /></label>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="card p-5 lg:p-6">
            <div className="eyebrow">Training</div>
            <button onClick={() => updateLog({ ...dailyLog, workout: { ...dailyLog.workout, done: !dailyLog.workout.done } })} className={`mt-4 flex w-full items-center gap-4 rounded-xl border p-4 text-left ${dailyLog.workout.done ? 'border-mint/30 bg-mint/8' : 'border-line bg-panel-2'}`}>
              <span className={`grid size-11 place-items-center rounded-xl ${dailyLog.workout.done ? 'bg-mint text-ink' : 'bg-[#20282e] text-muted'}`}>{dailyLog.workout.done ? <Check /> : <Dumbbell />}</span>
              <span><span className="block text-sm font-medium">{dailyLog.workout.done ? 'Workout complete' : 'Mark workout done'}</span><span className="mt-1 block text-xs text-muted">{dailyLog.workout.muscle_group ?? 'Hypertrophy session'}</span></span>
            </button>
            <div className="mt-3 grid grid-cols-[1fr_7rem] gap-2">
              <label className="text-[10px] text-muted">Muscle group<input aria-label="Muscle group" placeholder="e.g. Push" value={dailyLog.workout.muscle_group ?? ''} onChange={(event) => updateLog({ ...dailyLog, workout: { ...dailyLog.workout, muscle_group: event.target.value || undefined } })} className="mt-1 w-full !py-2 text-xs" /></label>
              <label className="text-[10px] text-muted">Minutes<input aria-label="Workout duration" type="number" inputMode="numeric" placeholder="60" value={dailyLog.workout.duration ?? ''} onChange={(event) => updateLog({ ...dailyLog, workout: { ...dailyLog.workout, duration: event.target.value ? Number(event.target.value) : undefined } })} className="mt-1 w-full !py-2 text-xs" /></label>
            </div>
          </section>

          <section className="card p-5 lg:p-6">
            <div className="eyebrow">Recovery check</div>
            <div className="mt-5 grid grid-cols-2 gap-5">
              <Metric label="Sleep quality" icon={<BedDouble size={15} />} value={dailyLog.sleep.quality} onChange={(value) => updateLog({ ...dailyLog, sleep: { ...dailyLog.sleep, quality: value } })} />
              <Metric label="Energy" icon={<BatteryMedium size={15} />} value={dailyLog.energy} onChange={(energy) => updateLog({ ...dailyLog, energy })} />
              <Metric label="Fatigue" icon={<BatteryMedium size={15} />} value={dailyLog.fatigue} onChange={(fatigue) => updateLog({ ...dailyLog, fatigue })} />
            </div>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <label className="text-[10px] text-muted">Bed time<input aria-label="Bed time" type="time" value={dailyLog.sleep.bed_time ?? ''} onChange={(event) => updateLog({ ...dailyLog, sleep: { ...dailyLog.sleep, bed_time: event.target.value || undefined } })} className="mt-1 w-full !py-2 text-xs" /></label>
              <label className="text-[10px] text-muted">Wake time<input aria-label="Wake time" type="time" value={dailyLog.sleep.wake_time ?? ''} onChange={(event) => updateLog({ ...dailyLog, sleep: { ...dailyLog.sleep, wake_time: event.target.value || undefined } })} className="mt-1 w-full !py-2 text-xs" /></label>
            </div>
            <label className="mt-3 block text-[10px] text-muted">Weekly body weight (kg)<input aria-label="Body weight" type="number" inputMode="decimal" step="0.1" placeholder="Log once a week" value={dailyLog.body_weight ?? ''} onChange={(event) => updateLog({ ...dailyLog, body_weight: event.target.value ? Number(event.target.value) : undefined })} className="mt-1 w-full !py-2 text-xs" /></label>
          </section>
        </div>
      </div>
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
        schedule={schedule}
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
        schedules={schedules}
        logs={logs}
        onClose={() => setWeeklyReviewOpen(false)}
        onSaveEntry={(targetDate, event, time, status) => saveEventEntry(targetDate, event, time, status).then(() => undefined)}
      />}
    </div>
  )
}

function Metric({ label, value, onChange, icon }: { label: string; value?: number; onChange: (value: number) => void; icon: React.ReactNode }) {
  return <div><div className="flex items-center gap-2 text-xs text-muted">{icon}{label}</div><div className="mt-3 flex gap-1">{[1,2,3,4,5].map((item) => <button aria-label={`${label} ${item}`} key={item} onClick={() => onChange(item)} className={`h-7 flex-1 rounded-md text-[10px] font-semibold ${item <= (value ?? 0) ? 'bg-mint text-ink' : 'bg-panel-2 text-muted'}`}>{item}</button>)}</div></div>
}
