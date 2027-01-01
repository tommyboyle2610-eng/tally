import { registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import { completeTask, reopenTask, setEntry } from './actions'
import { addDays, at, dayOf, timeLabel, toDate } from './dates'
import { native } from './device'
import { dayStatus, entryId } from './habits'
import { getState, settingsOf, subscribe, type State } from './store'

/** What was ticked or unticked on the home screen, by item key, and when. */
export type Ticks = Record<string, { on: boolean; at: number }>
interface Item { key: string | null; name: string; note: string; done: boolean }
interface Day { from: number; until: number; title: string; items: Item[] }

const Widget = registerPlugin<{
  ticks(): Promise<{ ticks: Ticks }>
  /** Shows new content and forgets the given ticks, unless they changed meanwhile. */
  update(o: { data: string | null; seen: Ticks }): Promise<void>
  pin(): Promise<{ asked: boolean }>
  addListener(name: 'ticked' | 'add', fn: () => void): Promise<PluginListenerHandle>
}>('Widget')

const DAYS = 7
const edge = (day: string, dayEnd: number) => +at(day, `0${dayEnd}:00`)

/** The coming days, worked out in advance so the widget can change day while Tally is closed. */
export function widgetDays(s: State, now: Date): Day[] {
  const { dayEnd } = settingsOf(s)
  const today = dayOf(now, dayEnd)
  const entries = new Map(s.entries.map((e) => [e.id, e]))
  const habits = s.habits.filter((h) => h.type !== 'quit').sort((a, b) => a.order - b.order)
  const tasks = s.tasks
    .filter((t) => (t.done ? t.doneAt && dayOf(new Date(t.doneAt), dayEnd) === today : t.due))
    .sort((a, b) => Number(a.done) - Number(b.done) || a.order - b.order)
  return Array.from({ length: DAYS }, (_, i) => {
    const day = addDays(today, i)
    const items: Item[] = []
    for (const h of habits) {
      const status = dayStatus(h, day, today, entries)
      if (status !== 'done' && status !== 'pending') continue
      const minutes = h.type === 'minutes'
      const spent = entries.get(entryId(h.id, day))?.value ?? 0
      // Minutes need a number, so those rows open Tally instead of ticking.
      items.push({ key: minutes ? null : `h|${h.id}|${day}`, name: h.name, note: minutes ? `${spent} of ${h.target} min` : '', done: status === 'done' })
    }
    for (const t of tasks) {
      if (t.done ? i > 0 : t.due! > day) continue
      const note = !t.done && t.due! < day ? 'Overdue' : t.time ? timeLabel(t.time) : ''
      items.push({ key: `t|${t.id}`, name: t.title, note, done: t.done })
    }
    return { from: edge(day, dayEnd), until: edge(addDays(day, 1), dayEnd), title: toDate(day).toLocaleDateString([], { weekday: 'long' }), items }
  })
}

/** Carries out ticks made on the home screen. Safe to repeat: anything already in the wanted state is left alone. */
export function applyTicks(ticks: Ticks) {
  const { dayEnd } = settingsOf(getState())
  for (const [key, { on, at: when }] of Object.entries(ticks)) {
    const s = getState()
    const [kind, id, day] = key.split('|')
    if (kind === 't') {
      const t = s.tasks.find((x) => x.id === id)
      if (!t || t.done === on) continue
      if (on) completeTask(t, new Date(when))
      else reopenTask(t)
    } else {
      const h = s.habits.find((x) => x.id === id)
      if (!h || !day) continue
      const done = dayStatus(h, day, dayOf(new Date(), dayEnd), new Map(s.entries.map((e) => [e.id, e]))) === 'done'
      if (done !== on) setEntry(h, day, on ? { value: 1, kind: 'log' } : null)
    }
  }
}

const COLORS = ['bg', 'raised', 'text', 'muted', 'accent', 'ink'] as const
/** Reads the real theme colors from the stylesheet, so the widget can't drift from the app. */
function look(s: State) {
  const { theme, mode, accent } = settingsOf(s)
  const read = (m: 'dark' | 'light') => {
    const el = document.createElement('div')
    Object.assign(el.dataset, { theme, mode: m, accent })
    document.body.append(el)
    const css = getComputedStyle(el)
    const colors = Object.fromEntries(COLORS.map((c) => [c, css.getPropertyValue(`--${c}`).trim()]))
    el.remove()
    return colors
  }
  return { square: ['bloc', 'comic', 'blank'].includes(theme), dark: read(mode === 'light' ? 'light' : 'dark'), light: read(mode === 'dark' ? 'dark' : 'light') }
}

let last: string | null | undefined
let running: Promise<void> = Promise.resolve()
async function push() {
  const { phase } = getState()
  if (phase !== 'auth' && phase !== 'ready') return
  let seen: Ticks = {}
  let data: string | null = null
  // Signed out: nothing from the last account may stay on the home screen.
  if (phase === 'ready') {
    seen = (await Widget.ticks()).ticks
    if (Object.keys(seen).length) {
      applyTicks(seen)
      // The store reports the change a moment later; waiting avoids a tick flicking off and on.
      await new Promise((r) => setTimeout(r, 300))
    }
    data = JSON.stringify({ look: look(getState()), days: widgetDays(getState(), new Date()) })
  }
  if (data === last && !Object.keys(seen).length) return
  await Widget.update({ data, seen })
  last = data
}

export async function startWidget() {
  if (!native) return
  let timer = 0
  const queue = () => {
    clearTimeout(timer)
    timer = window.setTimeout(() => (running = running.then(push).catch(console.error)), 250)
  }
  subscribe(queue)
  document.addEventListener('visibilitychange', queue)
  await Widget.addListener('ticked', queue)
  queue()
}

/** Runs `fn` when the widget's add button opened Tally. Returns a function that stops listening. */
export function onWidgetAdd(fn: () => void) {
  if (!native) return () => {}
  const handle = Widget.addListener('add', fn)
  return () => void handle.then((h) => h.remove())
}

/** Asks the launcher to place the widget. Resolves false where the launcher can't. */
export const pinWidget = async () => (await Widget.pin()).asked
