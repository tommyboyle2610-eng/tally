import { addDays, dayOf, daysBetween, nextMonthly, toDate, weekday } from './dates'
import type { Entry, Habit, Repeat, Task } from './types'

export type DayStatus = 'done' | 'missed' | 'pending' | 'rest' | 'off'
export type EntryMap = Map<string, Entry>

export const entryId = (habitId: string, day: string) => `${habitId}_${day}`
export const isPaused = (h: Habit, day: string) =>
  h.pauses.some((p) => day >= p.from && (p.to === null || day < p.to))

// shortcut: changing a schedule re-reads past days under the new one; store schedule history if that matters.
export function isScheduled(h: Habit, day: string) {
  if (day < h.start || isPaused(h, day)) return false
  const s = h.schedule
  if (s.kind === 'weekdays') return s.days.includes(weekday(day))
  if (s.kind === 'every') return daysBetween(h.start, day) % s.n === 0
  return true
}

export const isMet = (h: Habit, e?: Entry) =>
  e?.kind === 'log' && e.value >= (h.type === 'minutes' ? h.target : 1)

export function dayStatus(h: Habit, day: string, today: string, entries: EntryMap): DayStatus {
  const e = entries.get(entryId(h.id, day))
  if (isMet(h, e)) return 'done'
  if (e?.kind === 'rest') return 'rest'
  if (!isScheduled(h, day)) return 'off'
  return day >= today ? 'pending' : 'missed'
}

/** How much of today is done, from 0 to 1. A habit to quit counts as kept unless today has a slip. */
export function shareToday(h: Habit, today: string, entries: EntryMap) {
  const e = entries.get(entryId(h.id, today))
  if (h.type === 'quit') return e?.kind === 'slip' ? 0 : 1
  return isMet(h, e) ? 1 : h.type === 'minutes' ? Math.min(1, (e?.value ?? 0) / h.target) : 0
}

/** For habits to quit: days since the last slip, or since the start. */
function cleanRuns(h: Habit, today: string, entries: EntryMap) {
  const slips = [...entries.values()]
    .filter((e) => e.habitId === h.id && e.kind === 'slip' && e.date <= today)
    .map((e) => e.date)
    .sort()
  const marks = [h.start, ...slips, today]
  const gaps = marks.slice(1).map((d, i) => Math.max(0, daysBetween(marks[i], d)))
  return { current: gaps[gaps.length - 1], best: Math.max(...gaps) }
}

// Screens ask for the same streaks on every render, and the entry map is rebuilt whenever anything changes.
const cache = new WeakMap<EntryMap, Map<string, { h: Habit; run: { current: number; best: number } }>>()
export function streaks(h: Habit, today: string, entries: EntryMap) {
  const key = h.id + today
  const known = cache.get(entries) ?? new Map()
  cache.set(entries, known)
  if (known.get(key)?.h !== h) known.set(key, { h, run: countStreaks(h, today, entries) })
  return known.get(key)!.run as { current: number; best: number }
}

/** Rest days, paused days and a still-open today neither add to a streak nor break it. */
function countStreaks(h: Habit, today: string, entries: EntryMap) {
  if (h.type === 'quit') return cleanRuns(h, today, entries)
  let run = 0
  let best = 0
  for (let day = h.start; day <= today; day = addDays(day, 1)) {
    const s = dayStatus(h, day, today, entries)
    if (s === 'done') best = Math.max(best, ++run)
    else if (s === 'missed') run = 0
  }
  return { current: run, best }
}

/** How much today holds and how much of it is finished. Rest days and habits to quit don't count. */
export function dayCount(habits: Habit[], tasks: Task[], today: string, entries: EntryMap, dayEnd = 0) {
  const states = habits.filter((h) => h.type !== 'quit').map((h) => dayStatus(h, today, today, entries))
  const done = tasks.filter((t) => t.done && t.doneAt && dayOf(new Date(t.doneAt), dayEnd) === today).length
  const open = tasks.filter((t) => !t.done && t.due !== null && t.due <= today).length
  const finished = states.filter((s) => s === 'done').length + done
  return { finished, total: finished + open + states.filter((s) => s === 'pending').length }
}

/** Share of scheduled days completed, or null when nothing was scheduled. */
export function completion(habits: Habit[], from: string, to: string, today: string, entries: EntryMap) {
  let done = 0
  let total = 0
  for (const h of habits) {
    if (h.type === 'quit') continue
    for (let day = from; day <= to && day <= today; day = addDays(day, 1)) {
      const s = dayStatus(h, day, today, entries)
      if (s === 'done') done++
      if (s === 'done' || s === 'missed') total++
    }
  }
  return total ? done / total : null
}

export function nextDue(due: string, repeat: Repeat, today: string, monthDay: number | null = null) {
  const step = (d: string) => {
    if (repeat === 'weekly') return addDays(d, 7)
    if (repeat === 'monthly') return nextMonthly(d, monthDay ?? toDate(due).getDate())
    let n = addDays(d, 1)
    while (repeat === 'weekdays' && [0, 6].includes(weekday(n))) n = addDays(n, 1)
    return n
  }
  let d = step(due)
  while (d <= today) d = step(d)
  return d
}
