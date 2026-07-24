import { format } from 'date-fns'
import { ArrowLeft, ArrowRight, BedDouble, BriefcaseBusiness, CalendarDays, Check, Dumbbell, Link2, Store, Utensils } from 'lucide-react'
import { useState } from 'react'
import { tempoModules, type TempoModuleId, type TempoModuleManifest, type TempoModuleState } from '../lib/modules'
import type { CalendarEvent, DailyLog, DailySchedule, ShiftBlock } from '../lib/types'

const icons = {
  shifts: BriefcaseBusiness,
  sleep: BedDouble,
  nutrition: Utensils,
  workout: Dumbbell,
}

const accent = {
  uk: 'border-uk/25 bg-uk/10 text-uk',
  apac: 'border-apac/25 bg-apac/10 text-apac',
  us: 'border-us/25 bg-us/10 text-us',
  transition: 'border-transition/25 bg-transition/10 text-transition',
}

export function AppsView({
  enabled,
  toggle,
  blocks,
  schedules,
  logs,
  calendarEvents,
  openToday,
  openCalendar,
  openShiftPlanner,
}: {
  enabled: TempoModuleState
  toggle: (id: TempoModuleId) => void
  blocks: ShiftBlock[]
  schedules: DailySchedule[]
  logs: DailyLog[]
  calendarEvents: CalendarEvent[]
  openToday: () => void
  openCalendar: () => void
  openShiftPlanner: () => void
}) {
  const [active, setActive] = useState<TempoModuleId>()
  const activeManifest = tempoModules.find((module) => module.id === active)

  if (activeManifest) {
    return <ModuleWorkspace
      manifest={activeManifest}
      installed={enabled[activeManifest.id]}
      blocks={blocks}
      schedules={schedules}
      logs={logs}
      calendarEvents={calendarEvents}
      onBack={() => setActive(undefined)}
      onToggle={() => toggle(activeManifest.id)}
      openToday={openToday}
      openCalendar={openCalendar}
      openShiftPlanner={openShiftPlanner}
    />
  }

  return (
    <div className="fade-in mx-auto max-w-6xl px-5 lg:px-10 lg:pt-8">
      <div className="flex items-start gap-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-mint text-ink"><Store size={22} /></span>
        <div><div className="eyebrow">Built into Tempo</div><h1 className="mt-2 text-2xl font-semibold tracking-tight lg:text-3xl">Apps</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Each app owns its data and schedule. Tempo combines their time contributions into one calendar and day timeline.</p></div>
      </div>

      <div className="mt-7 grid gap-4 md:grid-cols-2">
        {tempoModules.map((module) => {
          const Icon = icons[module.id]
          const installed = enabled[module.id]
          return (
            <section key={module.id} className={`card p-5 transition ${installed ? '' : 'opacity-70'}`}>
              <div className="flex items-start gap-3">
                <span className={`grid size-11 shrink-0 place-items-center rounded-xl border ${accent[module.accent]}`}><Icon size={19} /></span>
                <div className="min-w-0 flex-1"><h2 className="font-semibold">{module.name}</h2><p className="mt-2 text-xs leading-5 text-muted">{module.description}</p></div>
              </div>
              <div className="mt-5 flex items-center gap-2">
                <button onClick={() => setActive(module.id)} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-panel-2 py-2.5 text-xs font-medium">Open app<ArrowRight size={14} /></button>
                <button onClick={() => toggle(module.id)} className={`rounded-xl px-4 py-2.5 text-xs font-semibold ${installed ? 'bg-mint text-ink' : 'border border-line text-muted'}`}>{installed ? 'Enabled' : 'Enable'}</button>
              </div>
            </section>
          )
        })}
      </div>

      <section className="mt-6 rounded-2xl border border-line bg-panel/60 p-5">
        <div className="flex items-center gap-2 text-xs font-medium"><Link2 size={15} className="text-mint" />Shared through Tempo Core</div>
        <p className="mt-3 text-xs leading-5 text-muted">Apps publish their scheduled times directly to the shared calendar.</p>
      </section>
    </div>
  )
}

function ModuleWorkspace({
  manifest,
  installed,
  blocks,
  schedules,
  logs,
  calendarEvents,
  onBack,
  onToggle,
  openToday,
  openCalendar,
  openShiftPlanner,
}: {
  manifest: TempoModuleManifest
  installed: boolean
  blocks: ShiftBlock[]
  schedules: DailySchedule[]
  logs: DailyLog[]
  calendarEvents: CalendarEvent[]
  onBack: () => void
  onToggle: () => void
  openToday: () => void
  openCalendar: () => void
  openShiftPlanner: () => void
}) {
  const Icon = icons[manifest.id]
  const stats = moduleStats(manifest.id, blocks, schedules, logs)
  const [tab, setTab] = useState<'overview' | 'schedule'>('overview')
  const today = format(new Date(), 'yyyy-MM-dd')
  const allOwned = calendarEvents.filter((event) => event.module_id === manifest.id)
  const ownedEvents = [
    ...allOwned.filter((event) => event.date >= today).sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`)),
    ...allOwned.filter((event) => event.date < today).sort((a, b) => `${b.date}${b.start}`.localeCompare(`${a.date}${a.start}`)),
  ]

  return (
    <div className="fade-in mx-auto max-w-5xl px-5 lg:px-10 lg:pt-8">
      <button onClick={onBack} className="flex items-center gap-2 text-xs text-muted"><ArrowLeft size={15} />All apps</button>
      <div className="mt-6 flex items-start gap-4">
        <span className={`grid size-14 shrink-0 place-items-center rounded-2xl border ${accent[manifest.accent]}`}><Icon size={24} /></span>
        <div className="min-w-0 flex-1"><div className="eyebrow">{installed ? 'Enabled' : 'Not contributing'}</div><h1 className="mt-2 text-2xl font-semibold">{manifest.name}</h1><p className="mt-2 text-sm leading-6 text-muted">{manifest.description}</p></div>
      </div>

      <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {stats.map((stat) => <div key={stat.label} className="card p-4"><div className="text-[10px] text-muted">{stat.label}</div><div className="tabular mt-3 text-2xl font-semibold">{stat.value}</div><div className="mt-1 text-[10px] text-muted">{stat.hint}</div></div>)}
      </div>

      <div className="mt-6 grid grid-cols-2 gap-2 rounded-xl bg-panel p-1">
        {(['overview', 'schedule'] as const).map((item) => <button key={item} onClick={() => setTab(item)} className={`rounded-lg py-2.5 text-xs capitalize ${tab === item ? 'bg-mint text-ink' : 'text-muted'}`}>{item}</button>)}
      </div>

      {tab === 'overview' && <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_.8fr]">
        <section className="card p-5">
          <div className="eyebrow">Connections</div>
          <div className="mt-4 space-y-3">{manifest.permissions.map((permission) => <div key={permission} className="flex items-start gap-3 rounded-xl bg-panel-2 p-3 text-xs text-muted"><span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-mint/10 text-mint"><Check size={11} /></span>{permission}</div>)}</div>
        </section>
        <section className="card p-5">
          <div className="eyebrow">Manage</div>
          <div className="mt-4 space-y-2">
            {manifest.id === 'shifts' && <button onClick={openShiftPlanner} className="flex w-full items-center justify-between rounded-xl bg-mint px-4 py-3 text-xs font-semibold text-ink">Manage shifts<ArrowRight size={14} /></button>}
            <button onClick={() => setTab('schedule')} className="flex w-full items-center justify-between rounded-xl bg-panel-2 px-4 py-3 text-xs">View app schedule<ArrowRight size={14} /></button>
            <button onClick={openToday} className="flex w-full items-center justify-between rounded-xl bg-panel-2 px-4 py-3 text-xs">Manage today’s times<ArrowRight size={14} /></button>
            <button onClick={openCalendar} className="flex w-full items-center justify-between rounded-xl bg-panel-2 px-4 py-3 text-xs"><span className="flex items-center gap-2"><CalendarDays size={14} />Calendar</span><ArrowRight size={14} /></button>
          </div>
          <button onClick={onToggle} className={`mt-4 w-full rounded-xl border py-3 text-xs ${installed ? 'border-line text-muted' : 'border-mint/30 text-mint'}`}>{installed ? 'Disable calendar contribution' : 'Enable app'}</button>
        </section>
      </div>}

      {tab === 'schedule' && <section className="mt-6 card p-5">
        <div className="eyebrow">Owned by {manifest.shortName}</div><h2 className="mt-2 text-lg font-semibold">Schedule</h2>
        <p className="mt-2 text-xs leading-5 text-muted">These times are published directly to Tempo Core. Open Today to adjust a specific day.</p>
        <div className="mt-5 space-y-2">
          {ownedEvents.slice(0, 40).map((event) => <div key={event.id} className="flex items-center gap-3 rounded-xl bg-panel-2 p-3"><div className="tabular w-20 shrink-0 text-[10px] text-muted">{format(new Date(`${event.date}T12:00:00`), 'd MMM')}<span className="mt-1 block text-xs text-white">{event.start}</span></div><div className="min-w-0 flex-1"><div className="truncate text-xs font-medium">{event.title}</div><div className="mt-1 text-[10px] text-muted">{event.end ? `Until ${event.end}` : 'Scheduled time'}</div></div></div>)}
          {!ownedEvents.length && <div className="rounded-xl border border-dashed border-line p-6 text-center text-xs text-muted">No schedule contributions yet.</div>}
        </div>
        <button onClick={openToday} className="mt-5 w-full rounded-xl bg-mint py-3 text-xs font-semibold text-ink">Manage today’s schedule</button>
      </section>}
    </div>
  )
}

function moduleStats(id: TempoModuleId, blocks: ShiftBlock[], schedules: DailySchedule[], logs: DailyLog[]) {
  if (id === 'shifts') return [
    { label: 'Rotations', value: String(blocks.length), hint: 'Configured blocks' },
    { label: 'Planned days', value: String(schedules.length), hint: 'In local calendar' },
    { label: 'Office days', value: String(schedules.filter((day) => day.work_mode === 'OFFICE').length), hint: 'Commute required' },
  ]
  if (id === 'sleep') {
    const qualities = logs.flatMap((log) => log.sleep.quality ? [log.sleep.quality] : [])
    return [
      { label: 'Sleep logs', value: String(logs.filter((log) => log.sleep.bed_time || log.sleep.wake_time).length), hint: 'Timed entries' },
      { label: 'Quality', value: qualities.length ? (qualities.reduce((sum, item) => sum + item, 0) / qualities.length).toFixed(1) : '—', hint: 'Average of 5' },
      { label: 'Recovery checks', value: String(logs.filter((log) => log.energy || log.fatigue).length), hint: 'Energy or fatigue' },
    ]
  }
  if (id === 'nutrition') {
    const meals = logs.reduce((sum, log) => sum + log.meals.filter((meal) => meal.logged).length, 0)
    const target = logs.length * 4
    return [
      { label: 'Meals logged', value: String(meals), hint: 'Across all days' },
      { label: 'Adherence', value: target ? `${Math.round(meals / target * 100)}%` : '—', hint: 'Four-meal target' },
      { label: 'Macro entries', value: String(logs.reduce((sum, log) => sum + log.meals.filter((meal) => meal.calories || meal.protein).length, 0)), hint: 'Calories or protein' },
    ]
  }
  const done = logs.filter((log) => log.workout.done).length
  return [
    { label: 'Workouts', value: String(done), hint: 'Completed sessions' },
    { label: 'Consistency', value: logs.length ? `${Math.round(done / logs.length * 100)}%` : '—', hint: 'Across logged days' },
    { label: 'Training time', value: `${logs.reduce((sum, log) => sum + (log.workout.duration ?? 0), 0)}m`, hint: 'Recorded duration' },
  ]
}
