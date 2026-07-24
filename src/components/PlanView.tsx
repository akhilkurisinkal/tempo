import { addMonths, endOfMonth, format, getDay, startOfMonth } from 'date-fns'
import { Bell, CalendarClock, CalendarPlus, Check, Cloud, Info, MapPin, Plus, Trash2, WifiOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import { getMeta, setMeta } from '../lib/db'
import { defaultReminderPreferences } from '../lib/notifications'
import { hasSupabaseConfig, supabase } from '../lib/supabase'
import type { LoggingFrequency, LoggingRhythm, ReminderEventType, ReminderPreferences, ShiftBlock, ShiftType } from '../lib/types'

const weekdays = [
  { value: 1, label: 'M' }, { value: 2, label: 'T' }, { value: 3, label: 'W' },
  { value: 4, label: 'T' }, { value: 5, label: 'F' }, { value: 6, label: 'S' }, { value: 0, label: 'S' },
]
const shiftMeta = {
  UK: { time: '13:30–23:00', color: 'bg-uk', note: 'Hybrid · pick 2 office days' },
  APAC: { time: '06:00–15:30', color: 'bg-apac', note: 'Hybrid · consecutive works best' },
  US: { time: '21:30–07:00', color: 'bg-us', note: 'Full WFH' },
}
const defaultRhythm: LoggingRhythm = { frequency: 'weekly', reviewDay: 0, reviewTime: '18:00' }
const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const reminderLabels: Record<ReminderEventType, string> = {
  wake: 'Wake',
  meal: 'Meals',
  gym: 'Gym',
  work: 'Shift',
  commute: 'Commute',
  wind_down: 'Wind-down',
  sleep: 'Sleep',
}

export function PlanView({
  blocks,
  saveBlock,
  deleteBlock,
}: {
  blocks: ShiftBlock[]
  saveBlock: (block: ShiftBlock) => Promise<void>
  deleteBlock: (id: string) => Promise<void>
}) {
  const nextMonth = addMonths(new Date(), blocks.length ? 1 : 0)
  const [shift, setShift] = useState<Exclude<ShiftType, 'TRANSITION'>>('UK')
  const [start, setStart] = useState(format(startOfMonth(nextMonth), 'yyyy-MM-dd'))
  const [end, setEnd] = useState(format(endOfMonth(nextMonth), 'yyyy-MM-dd'))
  const [officeDays, setOfficeDays] = useState<number[]>([2, 4])
  const [email, setEmail] = useState('')
  const [authMessage, setAuthMessage] = useState('')
  const [reminderMessage, setReminderMessage] = useState('')
  const [rhythm, setRhythm] = useState<LoggingRhythm>(defaultRhythm)
  const [reminders, setReminders] = useState<ReminderPreferences>(defaultReminderPreferences)

  useEffect(() => {
    void getMeta('logging_rhythm').then((stored) => {
      if (!stored?.value) return
      try {
        setRhythm({ ...defaultRhythm, ...JSON.parse(stored.value) as Partial<LoggingRhythm> })
      } catch {
        setRhythm(defaultRhythm)
      }
    })
    void getMeta('reminder_preferences').then((stored) => {
      if (!stored?.value) return
      try {
        const saved = JSON.parse(stored.value) as Partial<ReminderPreferences>
        setReminders({
          ...defaultReminderPreferences,
          ...saved,
          eventTypes: { ...defaultReminderPreferences.eventTypes, ...saved.eventTypes },
        })
      } catch {
        setReminders(defaultReminderPreferences)
      }
    })
  }, [])

  const updateRhythm = (next: LoggingRhythm) => {
    setRhythm(next)
    void setMeta('logging_rhythm', JSON.stringify(next))
    window.dispatchEvent(new CustomEvent('tempo:logging-rhythm', { detail: next }))
  }

  const updateReminders = (next: ReminderPreferences) => {
    setReminders(next)
    void setMeta('reminder_preferences', JSON.stringify(next))
    window.dispatchEvent(new CustomEvent('tempo:reminder-preferences', { detail: next }))
  }

  const toggleOfficeDay = (day: number) => {
    if (shift === 'US') return
    if (officeDays.includes(day)) setOfficeDays(officeDays.filter((item) => item !== day))
    else if (officeDays.length < 2) setOfficeDays([...officeDays, day])
  }

  const addBlock = async () => {
    await saveBlock({
      id: crypto.randomUUID(),
      shift_type: shift,
      start_date: start,
      end_date: end,
      office_weekdays: shift === 'US' ? [] : officeDays,
      updated_at: new Date().toISOString(),
    })
  }

  const magicLink = async () => {
    if (!supabase || !email) return
    const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin } })
    setAuthMessage(error ? error.message : 'Check your email for the sign-in link.')
  }

  const enableNotifications = async () => {
    if (!('Notification' in window)) {
      setReminderMessage('Notifications are not supported in this browser.')
      return
    }
    const result = await Notification.requestPermission()
    if (result === 'granted') {
      updateReminders({ ...reminders, enabled: true })
      setReminderMessage('Reminders enabled on this device.')
    } else {
      updateReminders({ ...reminders, enabled: false })
      setReminderMessage('Notification permission was not granted.')
    }
  }

  return (
    <div className="fade-in mx-auto max-w-6xl px-5 lg:px-10 lg:pt-8">
      <div><div className="eyebrow">Rotation builder</div><h1 className="mt-2 text-2xl font-semibold tracking-tight lg:text-3xl">Shift plan</h1><p className="mt-2 max-w-xl text-sm leading-6 text-muted">Map each irregular rotation. New daily schedules are generated on-device, with transition days inserted into available gaps.</p></div>
      <div className="mt-7 grid gap-6 xl:grid-cols-[1.2fr_.8fr]">
        <section className="card p-5 lg:p-7">
          <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-mint/10 text-mint"><CalendarPlus size={19} /></span><div><h2 className="font-semibold">Add a shift block</h2><p className="mt-1 text-xs text-muted">Dates can be changed month to month.</p></div></div>
          <div className="mt-7 grid grid-cols-3 gap-2">
            {(Object.keys(shiftMeta) as Array<keyof typeof shiftMeta>).map((item) => (
              <button key={item} onClick={() => { setShift(item); if (item === 'US') setOfficeDays([]); else if (!officeDays.length) setOfficeDays([2, 4]) }} className={`rounded-xl border p-3 text-left transition ${shift === item ? 'border-mint bg-mint/8' : 'border-line bg-panel-2'}`}>
                <span className={`block size-2 rounded-full ${shiftMeta[item].color}`} /><strong className="mt-3 block text-sm">{item}</strong><span className="mt-1 block text-[10px] text-muted">{shiftMeta[item].time}</span>
              </button>
            ))}
          </div>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <label className="text-xs text-muted">Starts<input className="mt-2 block w-full" type="date" value={start} onChange={(event) => setStart(event.target.value)} /></label>
            <label className="text-xs text-muted">Ends<input className="mt-2 block w-full" type="date" min={start} value={end} onChange={(event) => setEnd(event.target.value)} /></label>
          </div>
          <div className="mt-6">
            <div className="flex items-center justify-between"><span className="text-xs text-muted">Office weekdays</span><span className="text-[10px] text-muted">{shift === 'US' ? 'WFH all month' : `${officeDays.length}/2 selected`}</span></div>
            <div className="mt-3 grid grid-cols-7 gap-2">
              {weekdays.map(({ value, label }, index) => <button disabled={shift === 'US'} key={index} onClick={() => toggleOfficeDay(value)} className={`aspect-square rounded-lg text-xs font-medium ${officeDays.includes(value) ? 'bg-mint text-ink' : 'bg-panel-2 text-muted disabled:opacity-30'}`}>{label}</button>)}
            </div>
          </div>
          <div className="mt-5 flex items-start gap-2 rounded-xl border border-transition/15 bg-transition/5 p-3 text-xs leading-5 text-[#9fbab4]"><Info size={15} className="mt-0.5 shrink-0 text-transition" />If there is a 2–3 day gap from the prior shift, Tempo gradually moves sleep/wake times while retaining four meals.</div>
          <button disabled={!start || !end || start > end || (shift !== 'US' && officeDays.length !== 2)} onClick={() => void addBlock()} className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-mint py-3.5 text-sm font-semibold text-ink disabled:cursor-not-allowed disabled:opacity-40"><Plus size={17} />Generate schedules</button>
        </section>

        <div className="space-y-6">
          <section className="card p-5 lg:p-6">
            <div className="eyebrow">Your rotations</div>
            <div className="mt-4 space-y-3">
              {blocks.length === 0 && <div className="rounded-xl border border-dashed border-line p-5 text-center text-xs text-muted">No shift blocks yet</div>}
              {blocks.map((block) => (
                <div key={block.id} className="rounded-xl border border-line bg-panel-2 p-4">
                  <div className="flex items-start justify-between"><div className="flex items-center gap-3"><span className={`size-2.5 rounded-full ${shiftMeta[block.shift_type].color}`} /><div><strong className="text-sm">{block.shift_type} shift</strong><p className="mt-1 text-xs text-muted">{format(new Date(`${block.start_date}T12:00:00`), 'd MMM')} – {format(new Date(`${block.end_date}T12:00:00`), 'd MMM yyyy')}</p></div></div><button aria-label="Delete block" onClick={() => void deleteBlock(block.id)} className="rounded-lg p-2 text-muted hover:bg-[#2b1a1a] hover:text-[#ff8c8c]"><Trash2 size={15} /></button></div>
                  <div className="mt-3 flex items-center gap-2 text-[10px] text-muted"><MapPin size={12} />{block.office_weekdays.length ? `Office: ${block.office_weekdays.map((day) => weekdays.find((item) => item.value === day)?.label).join(' · ')}` : 'Work from home'}</div>
                </div>
              ))}
            </div>
          </section>

          <section className="card p-5 lg:p-6">
            <div className="flex items-center gap-3"><Cloud size={18} className="text-mint" /><div><div className="text-sm font-medium">Cloud backup</div><div className="mt-1 text-xs text-muted">{hasSupabaseConfig ? 'Supabase is configured' : 'Optional · local mode is fully functional'}</div></div></div>
            {hasSupabaseConfig ? <div className="mt-4 flex gap-2"><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" className="min-w-0 flex-1 text-sm" /><button onClick={() => void magicLink()} className="rounded-xl bg-white px-4 text-xs font-semibold text-ink">Sign in</button></div> : <div className="mt-4 flex items-start gap-2 rounded-xl bg-panel-2 p-3 text-xs leading-5 text-muted"><WifiOff size={15} className="mt-0.5 shrink-0" />Add the two Vite environment variables to enable background sync. Your local data is unaffected.</div>}
            {authMessage && <p className="mt-3 text-xs text-mint">{authMessage}</p>}
          </section>

          <section className="card p-5 lg:p-6">
            <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-transition/10 text-transition"><CalendarClock size={18} /></span><div><div className="text-sm font-medium">Logging rhythm</div><div className="mt-1 text-xs text-muted">Optional catch-up reminders</div></div></div>
            <div className="mt-4 grid grid-cols-3 gap-2">
              {(['manual', 'daily', 'weekly'] as LoggingFrequency[]).map((frequency) => <button key={frequency} onClick={() => updateRhythm({ ...rhythm, frequency })} className={`rounded-lg py-2.5 text-[10px] font-semibold capitalize ${rhythm.frequency === frequency ? 'bg-mint text-ink' : 'bg-panel-2 text-muted'}`}>{frequency}{frequency === 'weekly' && <span className="ml-1 opacity-60">★</span>}</button>)}
            </div>
            {rhythm.frequency === 'weekly' && <div className="mt-3 grid grid-cols-[1fr_7rem] gap-2"><select aria-label="Weekly review day" value={rhythm.reviewDay} onChange={(event) => updateRhythm({ ...rhythm, reviewDay: Number(event.target.value) })} className="!py-2 text-xs">{dayNames.map((day, index) => <option key={day} value={index}>{day}</option>)}</select><input aria-label="Weekly review time" type="time" value={rhythm.reviewTime} onChange={(event) => updateRhythm({ ...rhythm, reviewTime: event.target.value })} className="!py-2 text-xs" /></div>}
            {rhythm.frequency === 'daily' && <label className="mt-3 block text-[10px] text-muted">Daily review time<input aria-label="Daily review time" type="time" value={rhythm.reviewTime} onChange={(event) => updateRhythm({ ...rhythm, reviewTime: event.target.value })} className="mt-1 w-full !py-2 text-xs" /></label>}
            <p className="mt-3 text-[10px] leading-4 text-muted">Weekly review is suggested. Manual mode never reminds you.</p>
          </section>

          <section className="card p-5 lg:p-6">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-xl bg-apac/10 text-apac"><Bell size={18} /></span>
              <div className="min-w-0 flex-1"><div className="text-sm font-medium">Schedule reminders</div><div className="mt-1 text-xs text-muted">{reminders.enabled ? 'Enabled on this device' : 'Off'}</div></div>
              <button
                onClick={() => reminders.enabled ? updateReminders({ ...reminders, enabled: false }) : void enableNotifications()}
                className={`rounded-lg px-3 py-2 text-[10px] font-semibold ${reminders.enabled ? 'bg-mint text-ink' : 'bg-panel-2 text-muted'}`}
              >
                {reminders.enabled ? <span className="flex items-center gap-1"><Check size={12} />On</span> : 'Enable'}
              </button>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2">
              {(Object.keys(reminderLabels) as ReminderEventType[]).map((type) => (
                <button
                  key={type}
                  onClick={() => updateReminders({ ...reminders, eventTypes: { ...reminders.eventTypes, [type]: !reminders.eventTypes[type] } })}
                  className={`rounded-lg border py-2 text-[10px] ${reminders.eventTypes[type] ? 'border-apac/25 bg-apac/10 text-apac' : 'border-line text-muted'}`}
                >
                  {reminderLabels[type]}
                </button>
              ))}
            </div>
            <label className="mt-4 flex items-center justify-between gap-4 text-xs text-muted">
              Remind me before
              <select value={reminders.leadMinutes} onChange={(event) => updateReminders({ ...reminders, leadMinutes: Number(event.target.value) })} className="!w-auto !py-2 text-xs">
                {[0, 5, 10, 15, 30].map((minutes) => <option key={minutes} value={minutes}>{minutes === 0 ? 'At event time' : `${minutes} min`}</option>)}
              </select>
            </label>
            {reminderMessage && <p className="mt-3 text-xs text-mint">{reminderMessage}</p>}
            <p className="mt-3 text-[10px] leading-4 text-muted">Wake reminders fire at wake time. Other enabled events use the lead time above. Opening a reminder takes you to the correct day.</p>
          </section>
        </div>
      </div>
    </div>
  )
}
