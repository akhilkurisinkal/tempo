import { addDays, format, isToday, parseISO } from 'date-fns'
import {
  AlarmClock,
  BedDouble,
  BriefcaseBusiness,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Dumbbell,
  Footprints,
  Pencil,
  Plus,
  Save,
  Sparkles,
  Sun,
  Utensils,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { resolveCurrentPhase, type PhaseState } from '../lib/phase'
import type { DailySchedule, ScheduleEvent } from '../lib/types'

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

export function TodayView({
  date,
  setDate,
  schedule,
  schedules,
  saveSchedule,
  goToPlan,
}: {
  date: string
  setDate: (date: string) => void
  schedule?: DailySchedule
  schedules: DailySchedule[]
  saveSchedule: (schedule: DailySchedule) => Promise<unknown>
  goToPlan: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [draftEvents, setDraftEvents] = useState(schedule?.events ?? [])
  const liveDate = isToday(parseISO(date))
  const phase: PhaseState = useMemo(
    () => liveDate
      ? resolveCurrentPhase(schedules)
      : { current: undefined, next: schedule?.events[0], minutes: 0 },
    [liveDate, schedule, schedules],
  )
  const focusEvent = phase.current ?? phase.next

  useEffect(() => {
    setDraftEvents(schedule?.events ?? [])
    setEditing(false)
  }, [schedule])

  const changeDate = (amount: number) => setDate(format(addDays(parseISO(date), amount), 'yyyy-MM-dd'))
  const scrollToTimeline = () => document.getElementById('daily-timeline')?.scrollIntoView({ behavior: 'smooth' })
  const toggleEventDone = (event: ScheduleEvent) => {
    const completed = !event.completed
    void saveSchedule({
      ...schedule!,
      events: schedule!.events.map((candidate) => candidate.id === event.id
        ? {
            ...candidate,
            completed,
            completed_at: completed ? new Date().toISOString() : undefined,
          }
        : candidate),
      updated_at: new Date().toISOString(),
    })
  }

  if (!schedule) {
    return (
      <div className="mx-auto max-w-6xl px-5 pt-8 lg:px-10 lg:pt-10">
        <div className="mx-auto max-w-xl card p-7 text-center lg:p-10">
          <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-mint/10 text-mint"><AlarmClock size={26} /></div>
          <div className="eyebrow mt-6">Ready when you are</div>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">Map your first shift block</h1>
          <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-muted">Choose a date range and shift. Tempo will build every day locally, including office days, off days, and transition buffers.</p>
          <button onClick={goToPlan} className="mt-7 inline-flex items-center gap-2 rounded-xl bg-mint px-5 py-3 text-sm font-semibold text-ink"><Plus size={17} />Add shift block</button>
        </div>
      </div>
    )
  }

  return (
    <div className="fade-in mx-auto max-w-5xl px-5 lg:px-10 lg:pt-8">
      <div className="flex items-end justify-between">
        <div>
          <div className="eyebrow">{liveDate ? 'Today' : format(parseISO(date), 'EEEE')}</div>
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
        <div className="relative">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold tracking-wider ${colors[schedule.shift_type]}`}>{schedule.shift_type}</span>
            <span className="rounded-full border border-white/10 px-2.5 py-1 text-[10px] font-medium text-muted">{schedule.is_day_off ? 'DAY OFF' : schedule.work_mode}</span>
            {schedule.edited && <span className="text-[10px] text-muted">Edited</span>}
          </div>
          <p className="mt-7 text-xs font-medium uppercase tracking-[.15em] text-mint/70">{!liveDate ? 'Daily brief' : phase.current ? 'Current phase' : phase.next ? 'Up next' : 'Daily brief'}</p>
          <h2 className="mt-2 text-4xl font-semibold tracking-[-.04em] text-white lg:text-5xl">{focusEvent?.title ?? 'Plan the day'}</h2>
          <div className="mt-4 flex items-center gap-2 text-sm text-[#aeb9b0]">
            {phase.current && phase.next ? <><Clock3 size={15} /><span>Next: {phase.next.title} in <strong className="font-semibold text-white">{durationLabel(phase.minutes)}</strong></span></> : phase.next ? <><Clock3 size={15} /><span>At {phase.next.start} · <strong className="font-semibold text-white">{durationLabel(phase.minutes)}</strong> away</span></> : <span>Your schedule is saved on this device.</span>}
          </div>
          {(phase.next || phase.nextSleep) && (
            <div className="mt-6 max-w-xl rounded-2xl border border-white/10 bg-black/15 p-4">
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
              <button onClick={scrollToTimeline} className="mt-4 rounded-xl border border-white/10 px-4 py-2.5 text-xs font-medium text-[#c5cec7]">View timeline</button>
            </div>
          )}
        </div>
      </section>

      <section id="daily-timeline" className="card mt-6 scroll-mt-5 p-5 lg:p-7">
        <div className="flex items-center justify-between">
          <div><div className="eyebrow">Run of day</div><h2 className="mt-2 text-lg font-semibold">Timeline</h2></div>
          <button onClick={() => { setDraftEvents(schedule.events); setEditing(!editing) }} className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-xs text-muted hover:text-white"><Pencil size={14} />{editing ? 'Cancel' : 'Edit timeline'}</button>
        </div>
        <div className="mt-6 space-y-1">
          {(editing ? draftEvents : schedule.events).map((item, index) => {
            const Icon = icons[item.type]
            return (
              <div key={item.id} className={`timeline-line relative grid items-start gap-2 pb-5 ${editing ? 'grid-cols-[2.5rem_4rem_minmax(0,1fr)]' : 'grid-cols-[2.5rem_4rem_minmax(0,1fr)_2.25rem]'}`}>
                <div className={`relative z-10 grid size-10 place-items-center rounded-xl ${item.completed ? 'border border-mint/30 bg-mint/10 text-mint' : phase.current?.id === item.id ? 'bg-mint text-ink' : 'border border-line bg-panel-2 text-muted'}`}><Icon size={17} /></div>
                {editing ? <input aria-label={`${item.title} time`} type="time" value={item.start} onChange={(event) => setDraftEvents((events) => events.map((candidate, itemIndex) => itemIndex === index ? { ...candidate, start: event.target.value } : candidate))} className="mt-0.5 w-full !px-1.5 !py-2 text-xs" /> : <span className="tabular pt-2.5 text-xs font-medium text-muted">{item.start}</span>}
                <div className={`min-w-0 pt-1.5 ${item.completed && !editing ? 'opacity-55' : ''}`}>
                  {editing ? <input aria-label="Event title" value={item.title} onChange={(event) => setDraftEvents((events) => events.map((candidate, itemIndex) => itemIndex === index ? { ...candidate, title: event.target.value } : candidate))} className="w-full !py-2 text-sm" /> : <><div className={`truncate text-sm font-medium ${item.completed ? 'line-through' : ''}`}>{item.title}</div>{item.end && <div className="mt-1 text-xs text-muted">Until {item.end}</div>}</>}
                </div>
                {!editing && <button aria-label={item.completed ? `Mark ${item.title} as not done` : `Mark ${item.title} as done`} aria-pressed={Boolean(item.completed)} onClick={() => toggleEventDone(item)} className={`mt-0.5 grid size-9 place-items-center rounded-xl border transition ${item.completed ? 'border-mint bg-mint text-ink' : 'border-line bg-panel-2 text-muted hover:border-mint/50 hover:text-mint'}`}><Check size={16} strokeWidth={2.5} /></button>}
              </div>
            )
          })}
        </div>
        {editing && <button onClick={() => { void saveSchedule({ ...schedule, events: draftEvents, edited: true, updated_at: new Date().toISOString() }); setEditing(false) }} className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-mint py-3 text-sm font-semibold text-ink"><Save size={16} />Save timeline</button>}
      </section>
    </div>
  )
}
