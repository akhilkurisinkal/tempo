import { addDays, format, parseISO, subDays } from 'date-fns'
import { getEventStatus } from './eventLogging'
import type { DailyLog, DailySchedule, LoggingRhythm, ReminderEventType, ReminderPreferences, ScheduleEvent } from './types'

let timers: number[] = []
let reviewTimer: number | undefined

export const defaultReminderPreferences: ReminderPreferences = {
  enabled: false,
  leadMinutes: 10,
  eventTypes: {
    wake: true,
    meal: true,
    gym: true,
    work: true,
    commute: true,
    wind_down: true,
    sleep: true,
  },
}

const minutesOfDay = (time: string) => {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}

export function eventOccurrences(schedule: DailySchedule) {
  let dayOffset = 0
  let priorMinutes: number | undefined
  return schedule.events.map((event) => {
    const eventMinutes = minutesOfDay(event.start)
    if (priorMinutes !== undefined && priorMinutes - eventMinutes > 6 * 60) dayOffset += 1
    priorMinutes = eventMinutes
    const occursAt = addDays(parseISO(schedule.date), dayOffset)
    const [hours, minutes] = event.start.split(':').map(Number)
    occursAt.setHours(hours, minutes, 0, 0)
    return { event, occursAt }
  })
}

const notificationCopy: Record<ReminderEventType, (event: ScheduleEvent, lead: number) => { title: string; body: string }> = {
  wake: () => ({ title: 'Time to wake up', body: 'Open Tempo when you are up to log the actual time.' }),
  meal: (event, lead) => ({ title: `${event.title} in ${lead} min`, body: 'A consistent meal rhythm supports your calorie surplus.' }),
  gym: (_, lead) => ({ title: `Training in ${lead} min`, body: 'Your workout window is coming up.' }),
  work: (event, lead) => ({ title: `${event.title} in ${lead} min`, body: 'Your next shift is about to begin.' }),
  commute: (event, lead) => ({ title: `${event.title} in ${lead} min`, body: 'Allow enough time for the journey.' }),
  wind_down: (_, lead) => ({ title: `Wind-down in ${lead} min`, body: 'Start reducing light and stimulation for sleep.' }),
  sleep: (_, lead) => ({ title: `Sleep window in ${lead} min`, body: 'Your planned sleep time is approaching.' }),
}

export function scheduleLocalReminders(
  schedules: DailySchedule[],
  logs: DailyLog[],
  preferences: ReminderPreferences,
) {
  timers.forEach(window.clearTimeout)
  timers = []
  if (!preferences.enabled || !('Notification' in window) || Notification.permission !== 'granted' || !('serviceWorker' in navigator)) return

  const now = new Date()
  const relevantDates = new Set([
    format(subDays(now, 1), 'yyyy-MM-dd'),
    format(now, 'yyyy-MM-dd'),
    format(addDays(now, 1), 'yyyy-MM-dd'),
  ])
  for (const schedule of schedules.filter((item) => relevantDates.has(item.date))) {
    const log = logs.find((item) => item.date === schedule.date)
    for (const { event, occursAt } of eventOccurrences(schedule)) {
      if (event.type === 'custom') continue
      const eventType: ReminderEventType = event.type
      if (!preferences.eventTypes[eventType] || getEventStatus(log, event, schedule)) continue
      const lead = eventType === 'wake' ? 0 : preferences.leadMinutes
      const remindAt = new Date(occursAt.getTime() - lead * 60_000)
      const delay = remindAt.getTime() - now.getTime()
      if (delay <= 0 || delay > 48 * 60 * 60 * 1000) continue
      timers.push(window.setTimeout(async () => {
        const registration = await navigator.serviceWorker.ready
        const copy = notificationCopy[eventType](event, lead)
        await registration.showNotification(copy.title, {
          body: copy.body,
          icon: '/icons/icon-192.png',
          badge: '/icons/icon-192.png',
          tag: `tempo-${schedule.date}-${event.id}`,
          data: { url: `/?date=${schedule.date}`, eventId: event.id },
        })
      }, delay))
    }
  }
}

export function scheduleLoggingReviewReminder(rhythm: LoggingRhythm) {
  if (reviewTimer !== undefined) window.clearTimeout(reviewTimer)
  reviewTimer = undefined
  if (rhythm.frequency === 'manual' || Notification.permission !== 'granted' || !('serviceWorker' in navigator)) return

  const [hours, minutes] = rhythm.reviewTime.split(':').map(Number)
  const next = new Date()
  next.setHours(hours, minutes, 0, 0)
  if (rhythm.frequency === 'daily') {
    if (next <= new Date()) next.setDate(next.getDate() + 1)
  } else {
    const daysAhead = (rhythm.reviewDay - next.getDay() + 7) % 7
    next.setDate(next.getDate() + daysAhead)
    if (next <= new Date()) next.setDate(next.getDate() + 7)
  }

  reviewTimer = window.setTimeout(async () => {
    const registration = await navigator.serviceWorker.ready
    await registration.showNotification('Tempo · logging review', {
      body: rhythm.frequency === 'weekly'
        ? 'Take a few minutes to backfill the events that matter to you.'
        : 'Your optional daily check-in is ready.',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: 'tempo-logging-review',
      data: { url: '/' },
    })
    scheduleLoggingReviewReminder(rhythm)
  }, next.getTime() - Date.now())
}
