import { addDays, eachDayOfInterval, endOfWeek, format, parseISO, startOfWeek } from 'date-fns'
import { CalendarCheck, Check, ChevronRight, Clock3, Minus, Plus, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { getEventStatus } from '../lib/eventLogging'
import type { DailyLog, DailySchedule, ScheduleEvent } from '../lib/types'

export function CustomEventSheet({
  date,
  initialStart,
  initialEnd,
  onClose,
  onSave,
}: {
  date: string
  initialStart: string
  initialEnd: string
  onClose: () => void
  onSave: (title: string, start: string, end: string) => Promise<void>
}) {
  const [title, setTitle] = useState('')
  const [start, setStart] = useState(initialStart)
  const [end, setEnd] = useState(initialEnd)
  const [saving, setSaving] = useState(false)
  const save = async () => {
    if (!title.trim() || !start || !end) return
    setSaving(true)
    await onSave(title.trim(), start, end)
    setSaving(false)
  }
  return (
    <SheetFrame title="Add calendar item" eyebrow={format(parseISO(date), 'EEEE, d MMMM')} onClose={onClose}>
      <label className="text-xs text-muted">What do you want to do?<input autoFocus aria-label="Custom event title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Reading, appointment, personal project…" className="mt-2 w-full" /></label>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <label className="text-[10px] text-muted">Starts<input aria-label="Custom event start" type="time" value={start} onChange={(event) => setStart(event.target.value)} className="mt-1 w-full !py-2 text-xs" /></label>
        <label className="text-[10px] text-muted">Ends<input aria-label="Custom event end" type="time" value={end} onChange={(event) => setEnd(event.target.value)} className="mt-1 w-full !py-2 text-xs" /></label>
      </div>
      <p className="mt-3 text-[10px] leading-4 text-muted">This is owned by Tempo Core and remains visible even when health apps are disabled.</p>
      <button disabled={saving || !title.trim() || !start || !end} onClick={() => void save()} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-mint py-3 text-sm font-semibold text-ink disabled:opacity-40"><Plus size={15} />{saving ? 'Adding…' : 'Add to timeline'}</button>
    </SheetFrame>
  )
}

export function EventQuickLogSheet({
  event,
  date,
  existingTime,
  onClose,
  onSave,
}: {
  event: ScheduleEvent
  date: string
  existingTime?: string
  onClose: () => void
  onSave: (time: string, status: 'done' | 'skipped') => Promise<void>
}) {
  const [customOpen, setCustomOpen] = useState(Boolean(existingTime))
  const [customTime, setCustomTime] = useState(existingTime ?? format(new Date(), 'HH:mm'))
  const labelDate = format(parseISO(date), 'EEEE, d MMM')
  const crossesMidnight = Boolean(event.end && event.end <= event.start)

  return (
    <SheetFrame title={event.title} eyebrow={labelDate} onClose={onClose}>
      <p className="text-xs leading-5 text-muted">When did this actually happen?</p>
      {crossesMidnight && <p className="mt-2 rounded-xl border border-us/20 bg-us/5 p-3 text-[10px] leading-4 text-muted">This event starts {format(parseISO(date), 'EEEE')} and ends {format(addDays(parseISO(date), 1), 'EEEE')}. After-midnight times stay attached to this shift.</p>}
      <div className="mt-5 grid grid-cols-2 gap-2">
        <button onClick={() => void onSave(format(new Date(), 'HH:mm'), 'done')} className="rounded-xl bg-mint px-3 py-4 text-left text-ink">
          <span className="block text-xs font-semibold">Now</span>
          <span className="tabular mt-1 block text-[10px] opacity-60">{format(new Date(), 'HH:mm')}</span>
        </button>
        <button onClick={() => void onSave(event.start, 'done')} className="rounded-xl border border-line bg-panel-2 px-3 py-4 text-left">
          <span className="block text-xs font-semibold">Scheduled</span>
          <span className="tabular mt-1 block text-[10px] text-muted">{event.start}</span>
        </button>
      </div>
      <button onClick={() => setCustomOpen(true)} className="mt-2 flex w-full items-center justify-between rounded-xl border border-line px-4 py-3 text-xs text-muted">
        <span className="flex items-center gap-2"><Clock3 size={14} />Choose another time</span><ChevronRight size={14} />
      </button>
      {customOpen && (
        <div className="mt-3 flex gap-2 rounded-xl border border-mint/20 bg-mint/5 p-3">
          <input aria-label="Custom event time" type="time" value={customTime} onChange={(event) => setCustomTime(event.target.value)} className="min-w-0 flex-1 !py-2 text-sm" />
          <button onClick={() => void onSave(customTime, 'done')} className="rounded-xl bg-mint px-4 text-xs font-semibold text-ink">Save</button>
        </div>
      )}
      <button onClick={() => void onSave(event.start, 'skipped')} className="mt-5 w-full rounded-xl py-2 text-xs text-muted">Skip this event</button>
    </SheetFrame>
  )
}

export function DayEventPickerSheet({
  date,
  schedule,
  log,
  onClose,
  onSelect,
  onWeeklyReview,
}: {
  date: string
  schedule: DailySchedule
  log?: DailyLog
  onClose: () => void
  onSelect: (event: ScheduleEvent) => void
  onWeeklyReview: () => void
}) {
  return (
    <SheetFrame title="Log an event" eyebrow={format(parseISO(date), 'EEEE, d MMMM')} onClose={onClose}>
      <p className="text-xs leading-5 text-muted">Choose an event from this day. The date is already set.</p>
      <div className="mt-5 max-h-[48dvh] space-y-2 overflow-y-auto">
        {schedule.events.map((event) => {
          const status = getEventStatus(log, event, schedule)
          return (
            <button key={event.id} onClick={() => onSelect(event)} className="flex w-full items-center gap-3 rounded-xl border border-line bg-panel-2 p-3 text-left">
              <span className={`grid size-8 place-items-center rounded-lg ${status === 'done' ? 'bg-mint text-ink' : status === 'skipped' ? 'bg-white/5 text-muted' : 'bg-[#20282e] text-muted'}`}>
                {status === 'done' ? <Check size={15} /> : status === 'skipped' ? <Minus size={15} /> : <Clock3 size={14} />}
              </span>
              <span className="min-w-0 flex-1"><span className="block truncate text-xs font-medium">{event.title}</span><span className="tabular mt-1 block text-[10px] text-muted">{event.start}</span></span>
              <span className="text-[10px] capitalize text-muted">{status ?? 'Log'}</span>
            </button>
          )
        })}
      </div>
      <button onClick={onWeeklyReview} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-line py-3 text-xs font-medium text-muted"><CalendarCheck size={15} />Open weekly review</button>
    </SheetFrame>
  )
}

type StagedEntry = { time: string; status: 'done' | 'skipped' }
const reviewTypes = new Set<ScheduleEvent['type']>(['wake', 'meal', 'gym', 'sleep'])

export function WeeklyReviewSheet({
  anchorDate,
  schedules,
  logs,
  onClose,
  onSaveEntry,
}: {
  anchorDate: string
  schedules: DailySchedule[]
  logs: DailyLog[]
  onClose: () => void
  onSaveEntry: (date: string, event: ScheduleEvent, time: string, status: 'done' | 'skipped') => Promise<void>
}) {
  const [staged, setStaged] = useState<Record<string, StagedEntry>>({})
  const [customTarget, setCustomTarget] = useState<string>()
  const [customTime, setCustomTime] = useState('')
  const [saving, setSaving] = useState(false)
  const weekDays = useMemo(() => eachDayOfInterval({
    start: startOfWeek(parseISO(anchorDate), { weekStartsOn: 1 }),
    end: endOfWeek(parseISO(anchorDate), { weekStartsOn: 1 }),
  }), [anchorDate])
  const today = format(new Date(), 'yyyy-MM-dd')
  const days = useMemo(() => weekDays.map((day) => {
    const date = format(day, 'yyyy-MM-dd')
    const schedule = schedules.find((item) => item.date === date)
    const log = logs.find((item) => item.date === date)
    const missing = date > today ? [] : (schedule?.events ?? []).filter((event) =>
      reviewTypes.has(event.type) && !getEventStatus(log, event, schedule)
    )
    return { date, schedule, missing }
  }), [logs, schedules, today, weekDays])
  const missingEntries = days.flatMap((day) => day.missing.map((event) => ({ date: day.date, event })))

  const stage = (event: ScheduleEvent, entry: StagedEntry) =>
    setStaged((current) => ({ ...current, [event.id]: entry }))
  const saveReview = async () => {
    setSaving(true)
    for (const { date, event } of missingEntries) {
      const entry = staged[event.id]
      if (entry) await onSaveEntry(date, event, entry.time, entry.status)
    }
    setSaving(false)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-[75] overflow-y-auto bg-ink">
      <div className="safe-top safe-bottom mx-auto min-h-dvh max-w-2xl px-5 py-5">
        <div className="flex items-start justify-between">
          <div><div className="eyebrow">Batch catch-up</div><h2 className="mt-2 text-2xl font-semibold">Weekly review</h2><p className="mt-2 text-xs text-muted">{format(weekDays[0], 'd MMM')} – {format(weekDays[6], 'd MMM yyyy')} · only missing health events</p></div>
          <button aria-label="Close weekly review" onClick={onClose} className="rounded-xl border border-line p-2 text-muted"><X size={17} /></button>
        </div>

        <div className="mt-6 space-y-5">
          {days.map(({ date, missing }) => missing.length > 0 && (
            <section key={date}>
              <div className="eyebrow">{format(parseISO(date), 'EEEE · d MMM')}</div>
              <div className="mt-2 space-y-2">
                {missing.map((event) => {
                  const entry = staged[event.id]
                  return (
                    <div key={event.id} className="rounded-xl border border-line bg-panel p-3">
                      <div className="flex items-center justify-between"><span className="text-xs font-medium">{event.title}</span><span className="tabular text-[10px] text-muted">{entry ? `${entry.status} · ${entry.time}` : event.start}</span></div>
                      <div className="mt-3 grid grid-cols-3 gap-2">
                        <button onClick={() => stage(event, { time: event.start, status: 'done' })} className="rounded-lg bg-panel-2 py-2 text-[10px] text-muted">Scheduled</button>
                        <button onClick={() => { setCustomTarget(event.id); setCustomTime(event.start) }} className="rounded-lg bg-panel-2 py-2 text-[10px] text-muted">Enter time</button>
                        <button onClick={() => stage(event, { time: event.start, status: 'skipped' })} className="rounded-lg bg-panel-2 py-2 text-[10px] text-muted">Skip</button>
                      </div>
                      {customTarget === event.id && <div className="mt-2 flex gap-2"><input aria-label={`${event.title} review time`} type="time" value={customTime} onChange={(input) => setCustomTime(input.target.value)} className="min-w-0 flex-1 !py-2 text-xs" /><button onClick={() => { stage(event, { time: customTime, status: 'done' }); setCustomTarget(undefined) }} className="rounded-lg bg-mint px-3 text-[10px] font-semibold text-ink">Apply</button></div>}
                    </div>
                  )
                })}
              </div>
            </section>
          ))}
          {missingEntries.length === 0 && <div className="card p-8 text-center text-sm text-muted">Nothing missing this week.</div>}
        </div>

        {missingEntries.length > 0 && <div className="sticky bottom-0 mt-7 rounded-2xl border border-line bg-panel/95 p-3 backdrop-blur-xl">
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => setStaged(Object.fromEntries(missingEntries.map(({ event }) => [event.id, { time: event.start, status: 'done' }] as const)))} className="rounded-xl border border-line py-2.5 text-xs text-muted">Accept scheduled</button>
            <button onClick={() => setStaged((current) => ({ ...Object.fromEntries(missingEntries.map(({ event }) => [event.id, { time: event.start, status: 'skipped' }] as const)), ...current }))} className="rounded-xl border border-line py-2.5 text-xs text-muted">Skip remaining</button>
          </div>
          <button disabled={saving || Object.keys(staged).length === 0} onClick={() => void saveReview()} className="mt-2 w-full rounded-xl bg-mint py-3 text-sm font-semibold text-ink disabled:opacity-40">{saving ? 'Saving…' : `Save review · ${Object.keys(staged).length}`}</button>
        </div>}
      </div>
    </div>
  )
}

function SheetFrame({ title, eyebrow, onClose, children }: { title: string; eyebrow: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/65 backdrop-blur-sm sm:items-center sm:p-5" role="dialog" aria-modal="true" aria-label={title}>
      <div className="safe-bottom max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-[1.5rem] border border-line bg-panel p-5 shadow-2xl sm:rounded-[1.5rem] sm:p-6">
        <div className="flex items-start justify-between">
          <div><div className="eyebrow">{eyebrow}</div><h2 className="mt-2 text-xl font-semibold">{title}</h2></div>
          <button aria-label={`Close ${title}`} onClick={onClose} className="rounded-xl border border-line p-2 text-muted"><X size={17} /></button>
        </div>
        <div className="mt-5">{children}</div>
      </div>
    </div>
  )
}
