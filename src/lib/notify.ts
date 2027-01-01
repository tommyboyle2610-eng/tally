import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications'
import { completeTask, setEntry } from './actions'
import { addDays, at, dayOf, lateTime, remindAt, timeLabel } from './dates'
import { native } from './device'
import { dayStatus, isScheduled } from './habits'
import { getState, settingsOf, subscribe, type State } from './store'

/** Android fixes a channel's sound when it is made, so a new sound needs a new channel. */
export const CHANNEL = 'tally-chime'
const OLD_CHANNEL = 'reminders'
const SNOOZE_KEY = 'tally-snooze'
const SNOOZE_MIN = 30
const ASKED_KEY = 'tally-asked'
const DAYS_AHEAD = 30
const snoozes = (): Record<string, number> => {
  try {
    return JSON.parse(localStorage.getItem(SNOOZE_KEY) ?? '{}')
  } catch {
    return {}
  }
}

/** Android needs a stable 32-bit id per notification. */
export const hash = (s: string) => {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0
  return Math.abs(h) || 1
}

/** Everything that should be scheduled from now. Pure, so it can be tested. */
export function plan(s: State, now: Date, snoozed: Record<string, number>): LocalNotificationSchema[] {
  const { summaryAt, dayEnd } = settingsOf(s)
  const today = dayOf(now, dayEnd)
  const out: LocalNotificationSchema[] = []
  const entries = new Map(s.entries.map((e) => [e.id, e]))
  const add = (key: string, when: Date, title: string, body: string, extra: object, actionTypeId?: string) => {
    if (when > now)
      out.push({ id: hash(key), title, body, extra, actionTypeId, channelId: CHANNEL, schedule: { at: when, allowWhileIdle: true } })
  }
  for (const t of s.tasks) {
    if (t.done) continue
    const extra = { kind: 'task', id: t.id }
    if (t.remind && t.due && t.time) {
      const when = remindAt(t.due, t.time, t.remindBefore ?? 0, dayEnd)
      const ahead = dayOf(when, dayEnd) < t.due ? 'tomorrow at ' : ''
      add(`t${t.id}`, when, t.title, `Due ${ahead}${timeLabel(t.time)}`, extra, 'ITEM')
    }
    if (snoozed[t.id]) add(`s${t.id}`, new Date(snoozed[t.id]), t.title, 'Snoozed reminder', extra, 'ITEM')
  }
  for (const h of s.habits) {
    for (let i = 0; h.remindAt && i < DAYS_AHEAD; i++) {
      const day = addDays(today, i)
      if (!isScheduled(h, day) || dayStatus(h, day, today, entries) !== 'pending') continue
      const body = h.type === 'minutes' ? `${h.target} minutes today` : h.type === 'quit' ? 'Still going? Check in.' : 'Time for this habit'
      // Minutes and quit habits need a choice, so only a yes/no habit can be finished from the notification.
      add(`h${h.id}${day}`, at(day, lateTime(h.remindAt, dayEnd)), h.name, body, { kind: 'habit', id: h.id, day }, h.type === 'check' ? 'ITEM' : 'SNOOZE')
    }
    if (snoozed[h.id] && dayStatus(h, today, today, entries) === 'pending')
      add(`s${h.id}`, new Date(snoozed[h.id]), h.name, 'Snoozed reminder', { kind: 'habit', id: h.id, day: today }, h.type === 'check' ? 'ITEM' : 'SNOOZE')
  }
  for (let i = 0; summaryAt && i < DAYS_AHEAD; i++) {
    const day = addDays(today, i)
    const tasks = s.tasks.filter((t) => !t.done && t.due && t.due <= day).length
    const habits = s.habits.filter((h) => h.type !== 'quit' && isScheduled(h, day)).length
    if (!tasks && !habits) continue
    const parts = [tasks && `${tasks} ${tasks === 1 ? 'task' : 'tasks'}`, habits && `${habits} ${habits === 1 ? 'habit' : 'habits'}`]
    add(`m${day}`, at(day, lateTime(summaryAt, dayEnd)), 'Your day', parts.filter(Boolean).join(' and '), { kind: 'summary' })
  }
  // Android allows 500 alarms per app; the nearest ones matter most.
  return out.sort((a, b) => +a.schedule!.at! - +b.schedule!.at!).slice(0, 300)
}

let running: Promise<void> = Promise.resolve()
async function reschedule() {
  const s = getState()
  // Signed out: the last account's reminders must not keep appearing.
  if (s.phase === 'auth') localStorage.removeItem(SNOOZE_KEY)
  else if (s.phase !== 'ready') return
  const next = s.phase === 'ready' ? plan(s, new Date(), snoozes()) : []
  let { display } = await LocalNotifications.checkPermissions()
  // Reminders synced from another phone still need permission here. Ask once, not on every change.
  if (display !== 'granted' && next.length && !localStorage.getItem(ASKED_KEY)) {
    localStorage.setItem(ASKED_KEY, '1')
    display = (await LocalNotifications.requestPermissions()).display
  }
  if (display !== 'granted') return
  const { notifications } = await LocalNotifications.getPending()
  if (notifications.length) await LocalNotifications.cancel({ notifications: notifications.map(({ id }) => ({ id })) })
  // Asking for exact alarms without the permission makes the plugin open Android settings by itself.
  const isExactNotification = await exactAllowed()
  if (next.length) await LocalNotifications.schedule({ notifications: next.map((n) => ({ ...n, isExactNotification })) })
  // Only now does nothing point at the old channel; Android drops reminders whose channel is gone.
  await LocalNotifications.deleteChannel({ id: OLD_CHANNEL })
}

export async function startNotifications() {
  if (!native) return
  await LocalNotifications.createChannel({ id: CHANNEL, name: 'Reminders', importance: 4, vibration: true, sound: 'tally.wav' })
  const snooze = { id: 'snooze', title: `Snooze ${SNOOZE_MIN} min` }
  await LocalNotifications.registerActionTypes({
    types: [
      { id: 'ITEM', actions: [{ id: 'done', title: 'Mark done' }, snooze] },
      { id: 'SNOOZE', actions: [snooze] },
    ],
  })
  let timer = 0
  const queue = () => {
    clearTimeout(timer)
    timer = window.setTimeout(() => (running = running.then(reschedule).catch(console.error)), 800)
  }
  await LocalNotifications.addListener('localNotificationActionPerformed', ({ actionId, notification }) => {
    const { kind, id, day } = (notification.extra ?? {}) as { kind?: string; id?: string; day?: string }
    if (!id || (actionId !== 'done' && actionId !== 'snooze')) return
    const act = () => {
      const s = getState()
      if (s.phase !== 'ready') return false
      if (actionId === 'snooze') {
        const fresh = Object.entries(snoozes()).filter(([, t]) => t > Date.now())
        localStorage.setItem(SNOOZE_KEY, JSON.stringify({ ...Object.fromEntries(fresh), [id]: Date.now() + SNOOZE_MIN * 60_000 }))
        queue()
      } else if (kind === 'task') {
        const t = s.tasks.find((x) => x.id === id)
        if (t && !t.done) completeTask(t)
      } else {
        const h = s.habits.find((x) => x.id === id)
        if (h && day) setEntry(h, day, { value: 1, kind: 'log' })
      }
      return true
    }
    // A tap can launch the app, so the data may still be loading.
    if (!act()) {
      const stop = subscribe(() => act() && stop())
    }
  })
  subscribe(queue)
  document.addEventListener('visibilitychange', queue)
  queue()
}

/** Asks for permission the first time a reminder is switched on. Resolves false when refused. */
export async function askForReminders() {
  if (!native) return true
  let p = await LocalNotifications.checkPermissions()
  if (p.display !== 'granted') p = await LocalNotifications.requestPermissions()
  return p.display === 'granted'
}

/** Shows a reminder straight away, so the sound can be heard. */
export const testReminder = () =>
  LocalNotifications.schedule({ notifications: [{ id: hash('test'), title: 'This is how Tally sounds', body: 'Reminders arrive like this.', channelId: CHANNEL }] })

export const notificationsAllowed = async () => !native || (await LocalNotifications.checkPermissions()).display === 'granted'
export const exactAllowed = async () =>
  !native || (await LocalNotifications.checkExactNotificationSetting()).exact_alarm === 'granted'
export const openExactSetting = () => LocalNotifications.changeExactNotificationSetting()
