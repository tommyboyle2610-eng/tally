import { describe, expect, it } from 'vitest'
import { newTask } from '../src/lib/actions'
import { plan } from '../src/lib/notify'
import { emptyData, type State } from '../src/lib/store'
import { defaultSettings, type Habit } from '../src/lib/types'

const now = new Date(2027, 0, 1, 10, 0)
const habit: Habit = { id: 'h', name: 'Read', type: 'check', target: 1, schedule: { kind: 'weekdays', days: [5] }, start: '2026-12-01', remindAt: '20:00', pauses: [], order: 1 }
const state = (p: Partial<State>): State => ({ ...emptyData(), phase: 'ready', sync: 'local', email: null, ...p })

describe('reminder plan', () => {
  it('skips past times, finished tasks and reminders that are off', () => {
    const t = { due: '2027-01-01', time: '14:00', remind: true }
    const tasks = [
      newTask({ title: 'ok', ...t }), newTask({ title: 'past', ...t, time: '09:00' }),
      newTask({ title: 'done', ...t, done: true }), newTask({ title: 'off', ...t, remind: false }),
    ]
    expect(plan(state({ tasks }), now, {}).map((n) => n.title)).toEqual(['ok'])
  })
  it('reminds ahead of time and says when the task is due', () => {
    const t = { due: '2027-01-02', time: '15:15', remind: true }
    const at = (remindBefore?: number) => { const n = plan(state({ tasks: [{ ...newTask({ title: 'a', ...t }), remindBefore }] }), now, {})[0]; return [n.schedule!.at, n.body.replace(/\d.*/, '')] }
    expect(at(15)).toEqual([new Date(2027, 0, 2, 15, 0), 'Due '])
    expect(at(1440)).toEqual([new Date(2027, 0, 1, 15, 15), 'Due tomorrow at '])
    expect(at(undefined)).toEqual([new Date(2027, 0, 2, 15, 15), 'Due '])
  })
  it('reminds only on scheduled, unfinished days', () => {
    expect(plan(state({ habits: [habit] }), now, {})).toHaveLength(5)
    const entries = [{ id: 'h_2027-01-01', habitId: 'h', date: '2027-01-01', value: 1, kind: 'log' as const }]
    expect(plan(state({ habits: [habit], entries }), now, {})).toHaveLength(4)
  })
  it('counts the day in the summary and leaves empty days out', () => {
    const tasks = [newTask({ title: 'a', due: '2027-01-03' })]
    const out = plan(state({ tasks, meta: [{ ...defaultSettings, summaryAt: '08:00' }] }), now, {})
    expect(out[0].body).toBe('1 task')
    expect(out[0].schedule!.at!.getDate()).toBe(3)
  })
  it('gives every notification its own id and keeps snoozes', () => {
    const t = newTask({ title: 'a', due: '2027-01-01', time: '14:00', remind: true })
    const out = plan(state({ tasks: [t], habits: [{ ...habit, schedule: { kind: 'daily' } }] }), now, { [t.id]: +now + 60_000 })
    expect(out).toHaveLength(32)
    expect(new Set(out.map((n) => n.id)).size).toBe(32)
  })
})
