import { dayOf, lateTime, toDate } from './dates'
import { entryId, nextDue } from './habits'
import { getState, put, remove, settingsOf, uid, write, type Write } from './store'
import type { Coll, Entry, Habit, Task } from './types'

export const newTask = (p: Partial<Task>): Task => ({
  id: uid(), title: '', due: null, time: null, priority: 0, notes: '', subtasks: [], repeat: 'none',
  listId: null, remind: false, remindBefore: 0, done: false, doneAt: null, nextId: null, monthDay: null, order: Date.now(), ...p,
})

/** `when` is earlier than now for tasks ticked on the home screen while Tally was closed. */
export function completeTask(t: Task, when = new Date()) {
  const writes: Write[] = []
  let nextId: string | null = null
  if (t.repeat !== 'none' && t.due) {
    const monthDay = t.repeat === 'monthly' ? (t.monthDay ?? toDate(t.due).getDate()) : null
    const due = nextDue(t.due, t.repeat, dayOf(when, settingsOf(getState()).dayEnd), monthDay)
    // Built from the task and date, so finishing it on two phones makes one follow-up, not two.
    nextId = `${t.id.split('~')[0]}~${due}`
    if (getState().tasks.some((x) => x.id === nextId)) nextId = uid()
    const next: Task = {
      ...t, id: nextId, due, monthDay,
      subtasks: t.subtasks.map((s) => ({ ...s, done: false })),
    }
    writes.push({ coll: 'tasks', id: nextId, data: { ...next } })
  }
  writes.push({ coll: 'tasks', id: t.id, data: { ...t, done: true, doneAt: +when, nextId } })
  write(...writes)
}

export function reopenTask(t: Task) {
  const now = getState().tasks.find((x) => x.id === t.id) ?? t
  const writes: Write[] = [{ coll: 'tasks', id: t.id, data: { ...now, done: false, doneAt: null, nextId: null } }]
  const follow = getState().tasks.find((x) => x.id === now.nextId)
  if (follow && !follow.done) writes.push({ coll: 'tasks', id: follow.id, data: null })
  write(...writes)
}

export const setEntry = (h: Habit, date: string, p: Pick<Entry, 'value' | 'kind'> | null) => {
  const id = entryId(h.id, date)
  if (p) put('entries', { id, habitId: h.id, date, ...p })
  else remove('entries', id)
}

/** Deletes a document and returns a function that puts it, and anything removed with it, back. */
export function removeWithUndo(coll: Coll, id: string) {
  const s = getState()
  const gone: Write[] = []
  const doc = (s[coll] as { id: string }[]).find((x) => x.id === id)
  if (!doc) return () => {}
  gone.push({ coll, id, data: { ...doc } })
  const extra: Write[] = []
  if (coll === 'habits')
    for (const e of s.entries) if (e.habitId === id) gone.push({ coll: 'entries', id: e.id, data: { ...e } })
  if (coll === 'lists')
    for (const t of s.tasks)
      if (t.listId === id) {
        extra.push({ coll: 'tasks', id: t.id, data: { ...t, listId: null } })
        gone.push({ coll: 'tasks', id: t.id, data: { ...t } })
      }
  write(...gone.filter((g) => coll !== 'lists' || g.coll === 'lists').map((g) => ({ ...g, data: null })), ...extra)
  return () => write(...gone)
}

/** The order that puts a timed task before the first later one that day, leaving rows you moved by hand alone. */
export function orderByTime(t: Task, tasks: Task[], dayEnd: number) {
  if (!t.due || !t.time) return t.order
  const key = (x: Task) => lateTime(x.time!, dayEnd)
  const day = tasks.filter((x) => !x.done && x.due === t.due && x.id !== t.id).sort((a, b) => a.order - b.order)
  const earlier = day.findLastIndex((x) => x.time && key(x) <= key(t))
  const later = day.findIndex((x, i) => i > earlier && x.time && key(x) > key(t))
  if (later < 0) return earlier >= 0 && day[earlier].order >= t.order ? orderAt([...day.slice(0, earlier + 1), t, ...day.slice(earlier + 1)], earlier + 1) : t.order
  return orderAt([...day.slice(0, later), t, ...day.slice(later)], later)
}

/** The order value that places an item between its new neighbours. */
export const orderAt = (items: { order: number }[], index: number) => {
  const prev = items[index - 1]?.order
  const next = items[index + 1]?.order
  if (prev === undefined && next === undefined) return items[index].order
  if (prev === undefined) return next! - 1000
  if (next === undefined) return prev + 1000
  return (prev + next) / 2
}
