import { format } from 'date-fns'
import { useEffect, useState } from 'react'
import { registerSW } from 'virtual:pwa-register'
import { AppsView } from './components/AppsView'
import { CalendarView } from './components/CalendarView'
import { Chrome, type View } from './components/Chrome'
import { InsightsView } from './components/InsightsView'
import { PlanView } from './components/PlanView'
import { TodayView } from './components/TodayView'
import { useTempoData } from './hooks/useTempoData'
import { useTempoModules } from './hooks/useTempoModules'
import { getMeta, requestPersistentStorage } from './lib/db'
import { isEventEnabled } from './lib/modules'
import { defaultReminderPreferences, scheduleLocalReminders, scheduleLoggingReviewReminder } from './lib/notifications'
import { startSyncEngine, subscribeToSync, type SyncStatus } from './lib/sync'
import type { LoggingRhythm, ReminderEventType, ReminderPreferences } from './lib/types'

const updateSW = registerSW({
  immediate: true,
  onNeedRefresh: () => void updateSW(true),
})

export default function App() {
  const queryDate = new URLSearchParams(window.location.search).get('date')
  const [date, setDate] = useState(queryDate ?? format(new Date(), 'yyyy-MM-dd'))
  const [view, setView] = useState<View>('today')
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(navigator.onLine ? 'local-only' : 'offline')
  const [reminders, setReminders] = useState<ReminderPreferences>(defaultReminderPreferences)
  const data = useTempoData(date)
  const modules = useTempoModules()

  useEffect(() => {
    void requestPersistentStorage()
    const stop = startSyncEngine()
    const unsubscribe = subscribeToSync((status) => setSyncStatus(status))
    return () => { stop(); unsubscribe() }
  }, [])

  useEffect(() => {
    const eventTypes = Object.fromEntries(
      (Object.keys(reminders.eventTypes) as ReminderEventType[]).map((type) => [
        type,
        reminders.eventTypes[type] && isEventEnabled(type, modules.enabled),
      ]),
    ) as ReminderPreferences['eventTypes']
    scheduleLocalReminders(data.schedules, data.logs, { ...reminders, eventTypes })
  }, [data.logs, data.schedules, modules.enabled, reminders])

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
      {view === 'today' && <TodayView date={date} setDate={setDate} schedule={data.selectedSchedule} schedules={data.schedules} logs={data.logs} log={data.selectedLog} saveLog={data.saveLog} saveSchedule={data.saveSchedule} addCalendarItem={data.addCalendarItem} enabledModules={modules.enabled} />}
      {view === 'plan' && <PlanView blocks={data.blocks} saveBlock={data.saveBlock} deleteBlock={data.deleteBlock} />}
      {view === 'calendar' && <CalendarView schedules={data.schedules} logs={data.logs} openDate={openDate} enabledModules={modules.enabled} />}
      {view === 'apps' && <AppsView enabled={modules.enabled} toggle={modules.toggle} blocks={data.blocks} schedules={data.schedules} logs={data.logs} calendarEvents={data.calendarEvents} openToday={() => setView('today')} openCalendar={() => setView('calendar')} openShiftPlanner={() => setView('plan')} />}
      {view === 'insights' && <InsightsView schedules={data.schedules} logs={data.logs} enabledModules={modules.enabled} />}
    </Chrome>
  )
}
