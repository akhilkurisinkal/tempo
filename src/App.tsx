import { format } from 'date-fns'
import { useEffect, useState } from 'react'
import { registerSW } from 'virtual:pwa-register'
import { CalendarView } from './components/CalendarView'
import { Chrome, type View } from './components/Chrome'
import { InsightsView } from './components/InsightsView'
import { PlanView } from './components/PlanView'
import { TodayView } from './components/TodayView'
import { useTempoData } from './hooks/useTempoData'
import { getMeta, requestPersistentStorage } from './lib/db'
import { defaultReminderPreferences, scheduleLocalReminders, scheduleLoggingReviewReminder } from './lib/notifications'
import { startSyncEngine, subscribeToSync, type SyncStatus } from './lib/sync'
import type { LoggingRhythm, ReminderPreferences } from './lib/types'

registerSW({ immediate: true })

export default function App() {
  const queryDate = new URLSearchParams(window.location.search).get('date')
  const [date, setDate] = useState(queryDate ?? format(new Date(), 'yyyy-MM-dd'))
  const [view, setView] = useState<View>('today')
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(navigator.onLine ? 'local-only' : 'offline')
  const [reminders, setReminders] = useState<ReminderPreferences>(defaultReminderPreferences)
  const data = useTempoData(date)

  useEffect(() => {
    void requestPersistentStorage()
    const stop = startSyncEngine()
    const unsubscribe = subscribeToSync((status) => setSyncStatus(status))
    return () => { stop(); unsubscribe() }
  }, [])

  useEffect(() => {
    scheduleLocalReminders(data.schedules, data.logs, reminders)
  }, [data.logs, data.schedules, reminders])

  useEffect(() => {
    void getMeta('reminder_preferences').then((stored) => {
      if (!stored?.value) return
      try {
        const saved = JSON.parse(stored.value) as Partial<ReminderPreferences>
        setReminders({
          ...defaultReminderPreferences,
          ...saved,
          eventTypes: { ...defaultReminderPreferences.eventTypes, ...saved.eventTypes },
        })
      } catch { /* Keep reminders disabled if settings are invalid. */ }
    })
    const listener = (event: Event) => setReminders((event as CustomEvent<ReminderPreferences>).detail)
    window.addEventListener('tempo:reminder-preferences', listener)
    return () => window.removeEventListener('tempo:reminder-preferences', listener)
  }, [])

  useEffect(() => {
    const applyRhythm = (rhythm: LoggingRhythm) => scheduleLoggingReviewReminder(rhythm)
    void getMeta('logging_rhythm').then((stored) => {
      if (!stored?.value) return
      try { applyRhythm(JSON.parse(stored.value) as LoggingRhythm) } catch { /* Keep reminders optional. */ }
    })
    const listener = (event: Event) => applyRhythm((event as CustomEvent<LoggingRhythm>).detail)
    window.addEventListener('tempo:logging-rhythm', listener)
    return () => window.removeEventListener('tempo:logging-rhythm', listener)
  }, [])

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [view, date])

  const openDate = (selectedDate: string) => {
    setDate(selectedDate)
    setView('today')
  }

  return (
    <Chrome view={view} setView={setView} syncStatus={syncStatus}>
      {view === 'today' && <TodayView date={date} setDate={setDate} schedule={data.selectedSchedule} schedules={data.schedules} logs={data.logs} log={data.selectedLog} saveLog={data.saveLog} saveSchedule={data.saveSchedule} goToPlan={() => setView('plan')} />}
      {view === 'plan' && <PlanView blocks={data.blocks} saveBlock={data.saveBlock} deleteBlock={data.deleteBlock} />}
      {view === 'calendar' && <CalendarView schedules={data.schedules} logs={data.logs} openDate={openDate} />}
      {view === 'insights' && <InsightsView schedules={data.schedules} logs={data.logs} />}
    </Chrome>
  )
}
