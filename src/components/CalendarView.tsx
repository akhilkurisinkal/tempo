import { addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, getDate, isSameMonth, startOfMonth, startOfWeek, subMonths } from 'date-fns'
import { CalendarPlus, Check, ChevronLeft, ChevronRight, Clock3, Dumbbell, MapPin, Utensils } from 'lucide-react'
import { useState } from 'react'
import { freeTimeSlots } from '../lib/calendar'
import { schedulesForModules, type TempoModuleState } from '../lib/modules'
import type { DailyLog, DailySchedule } from '../lib/types'

const shiftStyle = {
  UK: 'bg-uk', APAC: 'bg-apac', US: 'bg-us', TRANSITION: 'bg-transition',
}

export function CalendarView({ schedules, logs, openDate, enabledModules }: { schedules: DailySchedule[]; logs: DailyLog[]; openDate: (date: string) => void; enabledModules: TempoModuleState }) {
  const [month, setMonth] = useState(startOfMonth(new Date()))
  const visibleSchedules = schedulesForModules(schedules, enabledModules)
  const days = eachDayOfInterval({ start: startOfWeek(startOfMonth(month), { weekStartsOn: 1 }), end: endOfWeek(endOfMonth(month), { weekStartsOn: 1 }) })
  return (
    <div className="fade-in mx-auto max-w-6xl px-5 lg:px-10 lg:pt-8">
      <div className="flex items-end justify-between"><div><div className="eyebrow">Month at a glance</div><h1 className="mt-2 text-2xl font-semibold tracking-tight lg:text-3xl">{format(month, 'MMMM yyyy')}</h1></div><div className="flex rounded-xl border border-line bg-panel p-1"><button onClick={() => setMonth(subMonths(month, 1))} className="rounded-lg p-2 text-muted hover:bg-panel-2"><ChevronLeft size={18} /></button><button onClick={() => setMonth(addMonths(month, 1))} className="rounded-lg p-2 text-muted hover:bg-panel-2"><ChevronRight size={18} /></button></div></div>
      <div className="mt-6 overflow-hidden rounded-2xl border border-line bg-panel">
        <div className="grid grid-cols-7 border-b border-line bg-[#101519]">{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map((day) => <div key={day} className="py-3 text-center text-[10px] font-semibold uppercase tracking-wider text-muted">{day.slice(0, 1)}<span className="hidden sm:inline">{day.slice(1)}</span></div>)}</div>
        <div className="grid grid-cols-7">
          {days.map((day) => {
            const key = format(day, 'yyyy-MM-dd')
            const schedule = visibleSchedules.find((item) => item.date === key)
            const log = logs.find((item) => item.date === key)
            const meals = log?.meals.filter((meal) => meal.logged).length ?? 0
            const freeMinutes = schedule ? freeTimeSlots(schedule.events).reduce((sum, slot) => sum + slot.duration, 0) : 0
            return <button key={key} aria-label={`Open ${format(day, 'd MMMM yyyy')}`} onClick={() => openDate(key)} className={`relative min-h-24 border-b border-r border-line p-2 text-left hover:bg-panel-2 sm:min-h-32 sm:p-3 ${!isSameMonth(day, month) ? 'opacity-25' : ''}`}>
              <div className="flex items-center justify-between"><span className="tabular text-xs text-muted">{getDate(day)}</span>{schedule?.work_mode === 'OFFICE' && <MapPin size={11} className="text-muted" />}</div>
              {schedule ? <>{schedule.shift_type !== 'CALENDAR' && <div className="mt-3 flex items-center gap-1.5"><span className={`size-1.5 rounded-full ${shiftStyle[schedule.shift_type]}`} /><span className="text-[9px] font-semibold sm:text-[10px]">{schedule.shift_type === 'TRANSITION' ? 'TRANS.' : schedule.shift_type}</span></div>}<div className="mt-3 flex flex-wrap gap-1 text-muted">{schedule.events.length > 0 && <span className="flex items-center gap-1 rounded bg-white/5 px-1 py-0.5 text-[8px]"><CalendarPlus size={9}/>{schedule.events.length}</span>}{freeMinutes > 0 && <span className="flex items-center gap-1 rounded bg-mint/8 px-1 py-0.5 text-[8px] text-mint"><Clock3 size={9}/>{Math.round(freeMinutes / 60 * 10) / 10}h</span>}{enabledModules.nutrition && meals > 0 && <span className="flex items-center gap-1 rounded bg-white/5 px-1 py-0.5 text-[8px]"><Utensils size={9}/>{meals}</span>}{enabledModules.workout && log?.workout.done && <span className="rounded bg-mint/10 p-0.5 text-mint"><Dumbbell size={10}/></span>}{enabledModules.nutrition && enabledModules.workout && meals === 4 && log?.workout.done && <Check size={11} className="text-mint" />}</div></> : <CalendarPlus size={12} className="mt-4 text-muted/40" />}
            </button>
          })}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-4 text-[10px] text-muted">{Object.entries(shiftStyle).map(([key, style]) => <span key={key} className="flex items-center gap-1.5"><span className={`size-1.5 rounded-full ${style}`} />{key}</span>)}</div>
    </div>
  )
}
