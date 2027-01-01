import { registerPlugin } from '@capacitor/core'
import { newTask } from './actions'
import { iso, toDate } from './dates'
import { native } from './device'
import { entryId } from './habits'
import { allWrites, emptyData, getState, write, type State } from './store'
import { defaultSettings, HUES, knownLook, type Data, type Entry, type Habit, type List, type Settings, type Task } from './types'

/** Opens Android's own "save as" screen. Resolves saved: false when the person backs out. */
const Backup = registerPlugin<{ save(o: { name: string; text: string }): Promise<{ saved: boolean }> }>('Backup')

const dataOf = ({ tasks, habits, entries, lists, meta }: State | Data): Data => ({ tasks, habits, entries, lists, meta })
export const backupText = (d: State | Data) => JSON.stringify({ app: 'tally', version: 1, savedAt: Date.now(), data: dataOf(d) })

export async function saveBackup(today: string) {
  const name = `tally-${today}.json`
  const text = backupText(getState())
  if (native) return (await Backup.save({ name, text })).saved
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
  return true
}

type Raw = Record<string, unknown>
const obj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v)
const text = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max
const name = (v: unknown, max: number): v is string => text(v, max) && v.length > 0
// Ids become part of a database path, so a slash must never get through.
const key = (v: unknown, max = 64): v is string => text(v, max) && /^[\w~-]+$/.test(v)
const num = (v: unknown, min = -Infinity, max = Infinity): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max
const int = (v: unknown, min: number, max: number): v is number => num(v, min, max) && Number.isInteger(v)
const day = (v: unknown): v is string => text(v, 10) && /^[12]\d{3}-\d\d-\d\d$/.test(v) && v >= '2000' && iso(toDate(v)) === v
const clock = (v: unknown): v is string => text(v, 5) && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)
const or = <T>(v: unknown, ok: (v: unknown) => v is T) => v === null || ok(v)
const within = <T extends string>(v: unknown, all: readonly T[]): v is T => (all as readonly unknown[]).includes(v)

// Each check mirrors firestore.rules, so a restored file can always sync. Unknown fields are left out.
function task(r: Raw): Task | null {
  const t = { ...newTask({ id: '' }), ...r } as Task
  const subs = t.subtasks as unknown
  if (!key(t.id) || !name(t.title, 500) || !or(t.due, day) || !or(t.time, clock) || !int(t.priority, 0, 3) || !text(t.notes, 10_000)) return null
  if (!Array.isArray(subs) || subs.length > 100 || !subs.every((s) => obj(s) && key(s.id) && text(s.text, 500) && typeof s.done === 'boolean')) return null
  if (!within(t.repeat, ['none', 'daily', 'weekdays', 'weekly', 'monthly']) || typeof t.remind !== 'boolean' || !int(t.remindBefore, 0, 1440) || typeof t.done !== 'boolean') return null
  if (!or(t.listId, key) || !or(t.nextId, key) || !or(t.doneAt, (v): v is number => num(v, 0, 8.64e15)) || !or(t.monthDay, (v): v is number => int(v, 1, 31)) || !num(t.order)) return null
  const { id, title, due, time, priority, notes, subtasks, repeat, listId, remind, remindBefore, done, doneAt, nextId, monthDay, order } = t
  return { id, title, due, time, priority, notes, subtasks: subtasks.map((s) => ({ id: s.id, text: s.text, done: s.done })), repeat, listId, remind, remindBefore, done, doneAt, nextId, monthDay, order }
}
function schedule(v: unknown): Habit['schedule'] | null {
  if (!obj(v)) return null
  if (v.kind === 'daily') return { kind: 'daily' }
  if (v.kind === 'every' && int(v.n, 1, 365)) return { kind: 'every', n: v.n }
  if (v.kind === 'weekdays' && Array.isArray(v.days) && v.days.length > 0 && v.days.length <= 7 && v.days.every((d) => int(d, 0, 6))) return { kind: 'weekdays', days: v.days as number[] }
  return null
}
function habit(r: Raw): Habit | null {
  const h = r as unknown as Habit
  const when = schedule(h.schedule)
  const pauses = h.pauses as unknown
  if (!when || !key(h.id) || !name(h.name, 200) || !within(h.type, ['check', 'minutes', 'quit']) || !num(h.target, 1, 1440) || !day(h.start) || !or(h.remindAt, clock) || !num(h.order)) return null
  if (!Array.isArray(pauses) || pauses.length > 500 || !pauses.every((p) => obj(p) && day(p.from) && or(p.to, day))) return null
  return {
    id: h.id, name: h.name, type: h.type, target: h.target, schedule: when, start: h.start, remindAt: h.remindAt, pauses: h.pauses.map((p) => ({ from: p.from, to: p.to })), order: h.order,
    ...(int(h.hue, 0, HUES - 1) ? { hue: h.hue } : {}),
  }
}
function entry(r: Raw): Entry | null {
  const { habitId, date, value, kind } = r
  if (!key(habitId) || !day(date) || !num(value, 0, 1440) || !within(kind, ['log', 'rest', 'slip'])) return null
  return { id: entryId(habitId, date), habitId, date, value, kind }
}
const list = ({ id, name: title, color, order }: Raw): List | null =>
  key(id) && name(title, 100) && text(color, 20) && num(order) ? { id, name: title, color, order } : null
function settings(r: Raw): Settings | null {
  const { theme, tone, mode, accent, taskDetail, summaryAt, dayEnd } = knownLook({ ...defaultSettings, ...r } as Settings)
  if (!within(tone, ['gentle', 'motivating', 'strict', 'silent']) || !within(mode, ['dark', 'light', 'system'])) return null
  if (!within(accent, ['amber', 'ice', 'coral', 'mint', 'violet']) || !within(taskDetail, ['full', 'medium', 'bare']) || !or(summaryAt, clock) || !int(dayEnd, 0, 4)) return null
  return { id: 'settings', theme, tone, mode, accent, taskDetail, summaryAt, dayEnd }
}

/** Reads a backup file. Throws when it isn't one; damaged items are left out and counted. */
export function parseBackup(source: string): { data: Data; savedAt: number | null; skipped: number } {
  const file: unknown = JSON.parse(source)
  if (!obj(file) || file.app !== 'tally' || file.version !== 1 || !obj(file.data)) throw new Error('Not a Tally backup')
  const from = file.data
  let skipped = 0
  const read = <T extends { id: string }>(coll: keyof Data, check: (r: Raw) => T | null) => {
    const rows = from[coll]
    if (!Array.isArray(rows)) throw new Error('Not a Tally backup')
    const good = new Map<string, T>()
    for (const r of rows) {
      const ok = obj(r) ? check(r) : null
      if (ok) good.set(ok.id, ok)
      else skipped++
    }
    return [...good.values()]
  }
  const data: Data = { ...emptyData(), tasks: read('tasks', task), habits: read('habits', habit), entries: read('entries', entry), lists: read('lists', list), meta: read('meta', settings) }
  return { data, savedAt: num(file.savedAt, 0, 8.64e15) ? file.savedAt : null, skipped }
}

/** Makes Tally hold exactly `data`. Returns a function that puts the previous data back. */
export function replaceAll(data: Data) {
  const before = dataOf(getState())
  const meta = data.meta.length ? data.meta : before.meta
  const next = allWrites({ ...data, meta })
  const kept = new Set(next.map((w) => `${w.coll}/${w.id}`))
  // New items go first, so an interruption leaves extra data rather than missing data.
  write(...next, ...allWrites(before).filter((w) => !kept.has(`${w.coll}/${w.id}`)).map((w) => ({ ...w, data: null })))
  return () => void replaceAll(before)
}
