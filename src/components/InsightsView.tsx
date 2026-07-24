import { Activity, ArrowDownRight, Dumbbell, Moon, Scale, Utensils } from 'lucide-react'
import type { TempoModuleState } from '../lib/modules'
import type { DailyLog, DailySchedule } from '../lib/types'

export function InsightsView({ schedules, logs, enabledModules }: { schedules: DailySchedule[]; logs: DailyLog[]; enabledModules: TempoModuleState }) {
  const withLogs = schedules.filter((schedule) => logs.some((log) => log.date === schedule.date))
  const workoutRate = withLogs.length ? Math.round(withLogs.filter((schedule) => logs.find((log) => log.date === schedule.date)?.workout.done).length / withLogs.length * 100) : 0
  const mealRate = logs.length ? Math.round(logs.reduce((sum, log) => sum + log.meals.filter((meal) => meal.logged).length, 0) / (logs.length * 4) * 100) : 0
  const sleepValues = logs.flatMap((log) => log.sleep.quality ? [log.sleep.quality] : [])
  const sleepAvg = sleepValues.length ? (sleepValues.reduce((a, b) => a + b, 0) / sleepValues.length).toFixed(1) : '—'
  const weights = logs.filter((log) => log.body_weight).sort((a, b) => a.date.localeCompare(b.date))
  const weightDelta = weights.length > 1 ? (weights.at(-1)!.body_weight! - weights[0].body_weight!).toFixed(1) : '—'
  const energy = logs.flatMap((log) => log.energy ? [log.energy] : [])
  const lowEnergy = energy.length >= 3 && energy.slice(-3).every((value) => value <= 2)
  const shiftRates = (['UK', 'APAC', 'US'] as const).map((shift) => {
    const dates = withLogs.filter((schedule) => schedule.shift_type === shift)
    const completed = dates.filter((schedule) => logs.find((log) => log.date === schedule.date)?.workout.done)
    return { shift, rate: dates.length ? Math.round(completed.length / dates.length * 100) : 0 }
  })
  const sleepVariance = (['UK', 'APAC', 'US'] as const).map((shift) => {
    const values = schedules.filter((schedule) => schedule.shift_type === shift).flatMap((schedule) => {
      const bed = logs.find((log) => log.date === schedule.date)?.sleep.bed_time
      if (!bed) return []
      const [hours, minutes] = bed.split(':').map(Number)
      return [hours * 60 + minutes]
    })
    if (values.length < 2) return { shift, deviation: null }
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length
    const deviation = Math.round(Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length))
    return { shift, deviation }
  })
  const weightPoints = weights.map((log, index) => {
    const all = weights.map((item) => item.body_weight!)
    const min = Math.min(...all)
    const max = Math.max(...all)
    const x = weights.length === 1 ? 50 : (index / (weights.length - 1)) * 100
    const y = max === min ? 50 : 90 - ((log.body_weight! - min) / (max - min)) * 80
    return `${x},${y}`
  }).join(' ')

  return (
    <div className="fade-in mx-auto max-w-6xl px-5 lg:px-10 lg:pt-8">
      <div><div className="eyebrow">Signals, not scores</div><h1 className="mt-2 text-2xl font-semibold tracking-tight lg:text-3xl">Health insights</h1><p className="mt-2 text-sm text-muted">Patterns are calculated from the data stored on this device.</p></div>
      {logs.length === 0 && <div className="mt-7 rounded-xl border border-apac/20 bg-apac/5 p-4 text-xs leading-5 text-[#cbb889]">Start checking off meals, workouts and recovery in Today. Insights will fill in automatically—nothing is sent to an analytics service.</div>}
      <div className="mt-7 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {enabledModules.workout && <Stat icon={<Dumbbell size={17}/>} label="Workout consistency" value={`${workoutRate}%`} hint="Across logged days" />}
        {enabledModules.nutrition && <Stat icon={<Utensils size={17}/>} label="Meal adherence" value={`${mealRate}%`} hint="4-meal target" />}
        {enabledModules.sleep && <Stat icon={<Moon size={17}/>} label="Sleep quality" value={sleepAvg} hint="Average out of 5" />}
        <Stat icon={<Scale size={17}/>} label="Weight movement" value={weightDelta === '—' ? '—' : `${Number(weightDelta) >= 0 ? '+' : ''}${weightDelta} kg`} hint="First to latest" />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-[1.2fr_.8fr]">
        {enabledModules.workout && <section className="card p-5 lg:p-7">
          <div className="eyebrow">Training by phase</div><h2 className="mt-2 text-lg font-semibold">Consistency across shifts</h2>
          <div className="mt-7 space-y-6">{shiftRates.map(({ shift, rate }) => <div key={shift}><div className="mb-2 flex justify-between text-xs"><span>{shift}</span><span className="tabular text-muted">{rate}%</span></div><div className="h-2 overflow-hidden rounded-full bg-panel-2"><div className={`h-full rounded-full ${shift === 'UK' ? 'bg-uk' : shift === 'APAC' ? 'bg-apac' : 'bg-us'}`} style={{ width: `${rate}%` }} /></div></div>)}</div>
        </section>}
        {enabledModules.sleep && <section className="card p-5 lg:p-7">
          <div className="flex items-center gap-3"><span className={`grid size-10 place-items-center rounded-xl ${lowEnergy ? 'bg-[#ff8c8c]/10 text-[#ff8c8c]' : 'bg-mint/10 text-mint'}`}><Activity size={19}/></span><div><div className="eyebrow">Burnout watch</div><h2 className="mt-1 text-sm font-semibold">{lowEnergy ? 'Recovery flag detected' : 'No sustained dip'}</h2></div></div>
          <p className="mt-5 text-sm leading-6 text-muted">{lowEnergy ? 'Energy has stayed at 2 or below for three check-ins. Consider trimming training volume and protecting the next sleep window.' : 'Tempo flags three consecutive low-energy check-ins. Keep logging energy to make this signal more useful.'}</p>
          <div className="mt-6 flex items-center gap-2 text-xs text-muted"><ArrowDownRight size={14}/>{energy.length ? `${energy.length} energy check-ins` : 'Awaiting recovery data'}</div>
        </section>}
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="card p-5 lg:p-7">
          <div className="eyebrow">Hardgainer trend</div><h2 className="mt-2 text-lg font-semibold">Body weight</h2>
          <div className="mt-5 h-32 rounded-xl bg-panel-2 p-4">
            {weights.length ? <svg aria-label="Body weight trend" viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full overflow-visible"><polyline points={weightPoints} fill="none" stroke="#b8f66b" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" /></svg> : <div className="grid h-full place-items-center text-xs text-muted">Add weekly weight from Today</div>}
          </div>
          {weights.length > 0 && <div className="mt-3 flex justify-between text-[10px] text-muted"><span>{weights[0].body_weight} kg</span><span>{weights.at(-1)?.body_weight} kg latest</span></div>}
        </section>
        {enabledModules.sleep && <section className="card p-5 lg:p-7">
          <div className="eyebrow">Sleep consistency</div><h2 className="mt-2 text-lg font-semibold">Bedtime variance by shift</h2>
          <div className="mt-5 divide-y divide-line">{sleepVariance.map(({ shift, deviation }) => <div key={shift} className="flex items-center justify-between py-3 text-sm"><span>{shift}</span><span className="tabular text-xs text-muted">{deviation === null ? 'Need 2 logs' : `± ${deviation} min`}</span></div>)}</div>
        </section>}
      </div>
    </div>
  )
}

function Stat({ icon, label, value, hint }: { icon: React.ReactNode; label: string; value: string; hint: string }) {
  return <div className="card p-4 lg:p-5"><div className="flex items-center gap-2 text-xs text-muted">{icon}<span className="truncate">{label}</span></div><div className="tabular mt-4 text-2xl font-semibold tracking-tight lg:text-3xl">{value}</div><div className="mt-1 text-[10px] text-muted">{hint}</div></div>
}
