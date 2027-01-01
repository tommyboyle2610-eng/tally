import { expect, it } from 'vitest'
import { newTask, orderByTime } from '../src/lib/actions'
import { dayCount, shareToday, type EntryMap } from '../src/lib/habits'
import { lit } from '../src/Scenes'
import type { Entry, Habit, Task } from '../src/lib/types'

const day = '2027-01-01'
const habit = (id: string, type: Habit['type']) => ({ id, name: id, type, target: 20, schedule: { kind: 'daily' }, start: '2026-12-01', remindAt: null, pauses: [], order: 1 }) as Habit
const map = (...e: [string, number, Entry['kind']][]): EntryMap => new Map(e.map(([habitId, value, kind]) => [`${habitId}_${day}`, { id: `${habitId}_${day}`, habitId, date: day, value, kind } as Entry]))

it('reads how much of a habit is done today', () => {
  expect(shareToday(habit('a', 'check'), day, map())).toBe(0)
  expect(shareToday(habit('a', 'minutes'), day, map(['a', 5, 'log']))).toBe(0.25)
  expect(shareToday(habit('a', 'quit'), day, map())).toBe(1)
  expect(shareToday(habit('a', 'quit'), day, map(['a', 1, 'slip']))).toBe(0)
})

it('counts the day without rest days or habits to quit', () => {
  const habits = [habit('a', 'check'), habit('b', 'check'), habit('c', 'check'), habit('q', 'quit')]
  const tasks = [{ done: false, due: day }, { done: false, due: '2027-01-05' }, { done: true, due: day, doneAt: new Date(2027, 0, 1, 9).getTime() }] as Task[]
  expect(dayCount(habits, tasks, day, map(['a', 1, 'log'], ['b', 0, 'rest']))).toEqual({ finished: 2, total: 4 })
})

it('never lights the last mark before the day is finished', () => {
  expect(lit({ finished: 31, total: 32 }, 16)).toBe(15)
  expect(lit({ finished: 32, total: 32 }, 16)).toBe(16)
  for (let n = 1; n <= 16; n++) for (let i = 0; i <= n; i++) expect(lit({ finished: i, total: n }, n)).toBe(i)
})
it('files a timed task before the first later one and leaves hand-sorted rows alone', () => {
  const t = (id: string, time: string | null, order: number) => newTask({ id, title: id, due: '2027-01-02', time, order })
  const place = (tasks: ReturnType<typeof t>[], n: ReturnType<typeof t>, dayEnd = 0) =>
    [...tasks, { ...n, order: orderByTime(n, tasks, dayEnd) }].sort((a, b) => a.order - b.order).map((x) => x.id).join('')
  const day = [t('a', '09:00', 1), t('x', null, 2), t('c', '15:00', 3)]
  expect(place(day, t('n', '08:00', 99))).toBe('naxc')
  expect(place(day, t('n', '11:00', 99))).toBe('axnc')
  expect(place(day, t('n', '18:00', 99))).toBe('axcn')
  expect(place(day, t('n', null, 99))).toBe('axcn')
  expect(place(day, t('n', '00:30', 99), 2)).toBe('axcn')
  expect(place([t('c', '15:00', 1), t('a', '09:00', 2)], t('n', '11:00', 99))).toBe('can')
})
