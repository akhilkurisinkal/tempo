import { addMonths, eachDayOfInterval, endOfMonth, endOfWeek, format, getDate, isSameMonth, startOfMonth, startOfWeek, subMonths } from 'date-fns'
import { Check, ChevronLeft, ChevronRight, Dumbbell, MapPin, Utensils } from 'lucide-react'
import { useState } from 'react'
import type { DailyLog, DailySchedule } from '../lib/types'

const shiftStyle = {
  UK: 'bg-uk', APAC: 'bg-apac', US: 'bg-us', TRANSITION: 'bg-transition',
}

export function CalendarView({ schedules, logs, openDate }: { schedules: DailySchedule[]; logs: DailyLog[]; openDate: (date: string) => void }) {
  const [month, setMonth] = useState(startOfMonth(new Date()))
  const days = eachDayOfInterval({ start: startOfWeek(startOfMonth(month), { weekStartsOn: 1 }), end: endOfWeek(endOfMonth(month), { weekStartsOn: 1 }) })
  return (
    <div className="fade-in mx-auto max-w-6xl px-5 lg:px-10 lg:pt-8">
      <div className="flex items-end justify-between"><div><div className="eyebrow">Month at a glance</div><h1 className="mt-2 text-2xl font-semibold tracking-tight lg:text-3xl">{format(month, 'MMMM yyyy')}</h1></div><div className="flex rounded-xl border border-line bg-panel p-1"><button onClick={() => setMonth(subMonths(month, 1))} className="rounded-lg p-2 text-muted hover:bg-panel-2"><ChevronLeft size={18} /></button><button onClick={() => setMonth(addMonths(month, 1))} className="rounded-lg p-2 text-muted hover:bg-panel-2"><ChevronRight size={18} /></button></div></div>
      <div className="mt-6 overflow-hidden rounded-2xl border border-line bg-panel">
        <div className="grid grid-cols-7 border-b border-line bg-[#101519]">{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map((day) => <div key={day} className="py-3 text-center text-[10px] font-semibold uppercase tracking-wider text-muted">{day.slice(0, 1)}<span className="hidden sm:inline">{day.slice(1)}</span></div>)}</div>
        <div className="grid grid-cols-7">
          {days.map((day) => {
            const key = format(day, 'yyyy-MM-dd')
            const schedule = schedules.find((item) => item.date === key)
            const log = logs.find((item) => item.date === key)
            const meals = log?.meals.filter((meal) => meal.logged).length ?? 0
            return <button key={key} onClick={() => schedule && openDate(key)} className={`relative min-h-24 border-b border-r border-line p-2 text-left sm:min-h-32 sm:p-3 ${!isSameMonth(day, month) ? 'opacity-25' : ''} ${schedule ? 'hover:bg-panel-2' : ''}`}>
              <div className="flex items-center justify-between"><span className="tabular text-xs text-muted">{getDate(day)}</span>{schedule?.work_mode === 'OFFICE' && <MapPin size={11} className="text-muted" />}</div>
              {schedule && <><div className="mt-3 flex items-center gap-1.5"><span className={`size-1.5 rounded-full ${shiftStyle[schedule.shift_type]}`} /><span className="text-[9px] font-semibold sm:text-[10px]">{schedule.shift_type === 'TRANSITION' ? 'TRANS.' : schedule.shift_type}</span></div><div className="mt-3 flex flex-wrap gap-1 text-muted">{meals > 0 && <span className="flex items-center gap-1 rounded bg-white/5 px-1 py-0.5 text-[8px]"><Utensils size={9}/>{meals}</span>}{log?.workout.done && <span className="rounded bg-mint/10 p-0.5 text-mint"><Dumbbell size={10}/></span>}{meals === 4 && log?.workout.done && <Check size={11} className="text-mint" />}</div></>}
            </button>
          })}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-4 text-[10px] text-muted">{Object.entries(shiftStyle).map(([key, style]) => <span key={key} className="flex items-center gap-1.5"><span className={`size-1.5 rounded-full ${style}`} />{key}</span>)}</div>
    </div>
  )
}
