import { expect, it } from 'vitest'
import { newTask } from '../src/lib/actions'
import { backupText, parseBackup } from '../src/lib/backup'
import { dayOf, lateTime } from '../src/lib/dates'
import { dayCount } from '../src/lib/habits'
import { plan } from '../src/lib/notify'
import { emptyData, settingsOf } from '../src/lib/store'
import { defaultSettings, type Habit } from '../src/lib/types'

const habit: Habit = { id: 'h', name: 'Read', type: 'check', target: 1, schedule: { kind: 'daily' }, start: '2026-12-01', remindAt: '00:30', pauses: [{ from: '2026-12-05', to: null }], order: 1, hue: 2 }
const data = {
  ...emptyData(), habits: [habit], tasks: [newTask({ id: 't~2027-01-01', title: 'Rent', subtasks: [{ id: 's', text: 'x', done: true }] })],
  entries: [{ id: 'h_2027-01-01', habitId: 'h', date: '2027-01-01', value: 1, kind: 'log' as const }], lists: [{ id: 'l', name: 'Home', color: '#fff', order: 1 }], meta: [{ ...defaultSettings, dayEnd: 2 }],
}

it('reads back exactly what it saved', () => {
  expect(parseBackup(backupText(data))).toMatchObject({ data, skipped: 0 })
})
it('refuses other files', () => {
  for (const s of ['', 'hello', '[]', '{"app":"tally","version":1}', '{"app":"other","version":1,"data":{}}', '{"app":"tally","version":1,"data":{"tasks":5}}']) expect(() => parseBackup(s)).toThrow()
})
it('leaves out damaged items and unknown fields, and counts them', () => {
  const bad = {
    ...data,
    tasks: [{ ...data.tasks[0], extra: 1 }, { ...data.tasks[0], id: 'a/b' }, { title: 'no id' }, null],
    habits: [habit, { ...habit, id: 'x', schedule: { kind: 'every', n: 0 } }, { ...habit, id: 'y', start: '2027-13-40' }],
    meta: [{ ...defaultSettings, theme: 'fern', accent: 'mint' }],
  }
  const out = parseBackup(backupText(bad as never))
  // A theme that no longer exists becomes the default look instead of losing the other settings.
  expect(out.data).toEqual({ ...data, meta: [defaultSettings] })
  expect(out.skipped).toBe(5)
})
it('swaps a removed theme for the default and leaves real choices alone', () => {
  const s = (theme: string) => settingsOf({ ...data, meta: [{ ...defaultSettings, theme: theme as never, accent: 'mint', tone: 'strict' }], phase: 'ready', sync: 'local', email: null })
  for (const gone of ['fern', 'ember', 'arcade', 'synth', 'receipt']) expect(s(gone)).toMatchObject({ theme: 'buddies', accent: 'coral', tone: 'strict' })
  expect(s('slate')).toMatchObject({ theme: 'slate', accent: 'mint' })
})
it('runs the day past midnight', () => {
  const night = new Date(2027, 0, 2, 0, 30)
  expect([dayOf(night, 0), dayOf(night, 2), dayOf(new Date(2027, 0, 2, 2, 0), 2)]).toEqual(['2027-01-02', '2027-01-01', '2027-01-02'])
  expect([lateTime('00:30', 2), lateTime('02:00', 2), lateTime('00:30', 0)]).toEqual(['24:30', '02:00', '00:30'])
  const done = [newTask({ title: 'a', done: true, doneAt: +night })]
  expect(dayCount([], done, '2027-01-01', new Map(), 2).finished).toBe(1)
  expect(dayCount([], done, '2027-01-01', new Map(), 0).finished).toBe(0)
})
it('sends a late reminder at the end of its own day', () => {
  const s = { ...data, habits: [{ ...habit, pauses: [] }], entries: [], phase: 'ready' as const, sync: 'local' as const, email: null }
  const first = plan(s, new Date(2027, 0, 1, 12, 0), {})[0]
  expect(first.extra).toMatchObject({ day: '2027-01-01' })
  expect(first.schedule!.at).toEqual(new Date(2027, 0, 2, 0, 30))
})
