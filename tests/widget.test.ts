import { afterEach, describe, expect, it } from 'vitest'
import { newTask } from '../src/lib/actions'
import { emptyData, getState, setState, useBackend, type State } from '../src/lib/store'
import { defaultSettings, type Entry, type Habit, type Task } from '../src/lib/types'
import { applyTicks, widgetDays } from '../src/lib/widget'

const now = new Date(2027, 0, 1, 10, 0)
const habit: Habit = { id: 'h', name: 'Read', type: 'check', target: 1, schedule: { kind: 'daily' }, start: '2026-12-01', remindAt: null, pauses: [], order: 1 }
const state = (p: Partial<State>): State => ({ ...emptyData(), phase: 'ready', sync: 'local', email: null, ...p })
const names = (s: State, i: number, at = now) => widgetDays(s, at)[i].items.map((x) => x.name)

describe('widget days', () => {
  it('shows today’s habits and tasks, and carries unfinished tasks forward', () => {
    const tasks = [
      newTask({ title: 'now', due: '2027-01-01', order: 1 }), newTask({ title: 'late', due: '2026-12-30', order: 2 }),
      newTask({ title: 'tomorrow', due: '2027-01-02', order: 3 }), newTask({ title: 'someday', order: 4 }),
      newTask({ title: 'finished', done: true, doneAt: +now, order: 5 }),
    ]
    const s = state({ habits: [habit, { ...habit, id: 'q', name: 'Smoking', type: 'quit' }], tasks })
    expect(names(s, 0)).toEqual(['Read', 'now', 'late', 'finished'])
    expect(names(s, 1)).toEqual(['Read', 'now', 'late', 'tomorrow'])
    expect(widgetDays(s, now)[0].items[2].note).toBe('Overdue')
  })
  it('makes minutes open Tally and leaves rest days out', () => {
    const s = state({ habits: [{ ...habit, type: 'minutes', target: 20 }] })
    expect(widgetDays(s, now)[0].items[0]).toMatchObject({ key: null, note: '0 of 20 min' })
    const entries: Entry[] = [{ id: 'h_2027-01-01', habitId: 'h', date: '2027-01-01', value: 0, kind: 'rest' }]
    expect(names(state({ habits: [habit], entries }), 0)).toEqual([])
  })
  it('changes day at the chosen hour, with no gaps', () => {
    const s = state({ meta: [{ ...defaultSettings, dayEnd: 3 }] })
    const days = widgetDays(s, new Date(2027, 0, 2, 1, 0))
    expect(days[0].until).toBe(+new Date(2027, 0, 2, 3, 0))
    expect(days.slice(1).every((d, i) => d.from === days[i].until)).toBe(true)
  })
})

describe('ticks from the home screen', () => {
  const before = getState()
  afterEach(() => { useBackend(null); setState(before) })
  const begin = (p: Partial<State>) => {
    setState(state(p))
    useBackend({
      async write(writes) {
        for (const { coll, id, data } of writes) {
          const rest = (getState()[coll] as { id: string }[]).filter((x) => x.id !== id)
          setState({ [coll]: data ? [...rest, data] : rest })
        }
      },
      stop() {},
    })
  }
  it('saves a habit on the day it was ticked, and can undo it', () => {
    begin({ habits: [habit] })
    applyTicks({ 'h|h|2026-12-31': { on: true, at: 1 } })
    applyTicks({ 'h|h|2026-12-31': { on: true, at: 1 } })
    expect(getState().entries).toMatchObject([{ id: 'h_2026-12-31', value: 1, kind: 'log' }])
    applyTicks({ 'h|h|2026-12-31': { on: false, at: 2 } })
    expect(getState().entries).toEqual([])
  })
  it('finishes a repeating task as of when it was ticked, and only once', () => {
    begin({ tasks: [newTask({ id: 'a', title: 'Water', due: '2027-01-01', repeat: 'daily' })] })
    const ticks = { 't|a': { on: true, at: +now } }
    applyTicks(ticks)
    applyTicks(ticks)
    const tasks = getState().tasks as Task[]
    expect(tasks).toHaveLength(2)
    expect(tasks.find((t) => t.done)!.doneAt).toBe(+now)
    expect(tasks.find((t) => !t.done)!.due).toBe('2027-01-02')
  })
  it('ignores items that no longer exist', () => {
    begin({})
    applyTicks({ 't|gone': { on: true, at: 1 }, 'h|gone|2027-01-01': { on: true, at: 1 } })
    expect(getState().tasks).toEqual([])
    expect(getState().entries).toEqual([])
  })
})
