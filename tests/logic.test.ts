import { describe, expect, it } from 'vitest'
import { addDays, daysBetween, nextMonthly, weekStart } from '../src/lib/dates'
import { completion, dayStatus, entryId, nextDue, streaks } from '../src/lib/habits'
import { parse } from '../src/lib/parse'
import type { Entry, Habit } from '../src/lib/types'

const today = '2027-01-01' // a Friday
const habit = (p: Partial<Habit> = {}): Habit => ({
  id: 'h', name: 'Read', type: 'check', target: 1, schedule: { kind: 'daily' },
  start: '2026-12-22', remindAt: null, pauses: [], order: 0, ...p,
})
const log = (days: string[], p: Partial<Entry> = {}) =>
  new Map(days.map((date) => [entryId('h', date), { id: entryId('h', date), habitId: 'h', date, value: 1, kind: 'log', ...p } as Entry]))

describe('dates', () => {
  it('steps across year and leap boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe(today)
    expect(nextMonthly('2027-01-31', 31)).toBe('2027-02-28')
    expect(nextMonthly('2027-02-28', 31)).toBe('2027-03-31')
    expect(nextMonthly('2026-12-15', 15)).toBe('2027-01-15')
    expect(nextMonthly('2027-02-01', 31)).toBe('2027-02-28')
    expect(daysBetween('2028-02-28', '2028-03-01')).toBe(2)
    expect(weekStart('2027-01-03')).toBe('2026-12-28')
  })
})

describe('streaks', () => {
  it('ignores an unfinished today but breaks on a missed day', () => {
    expect(streaks(habit(), today, log(['2026-12-30', '2026-12-31'])).current).toBe(2)
    expect(streaks(habit(), today, log(['2026-12-29', '2026-12-30'])).current).toBe(0)
    expect(streaks(habit(), today, log(['2026-12-29', '2026-12-30'])).best).toBe(2)
  })
  it('survives rest days and pauses', () => {
    const e = log(['2026-12-29', '2026-12-31'])
    e.set(entryId('h', '2026-12-30'), { ...e.get(entryId('h', '2026-12-31'))!, date: '2026-12-30', kind: 'rest' })
    expect(streaks(habit(), today, e).current).toBe(2)
    const paused = habit({ pauses: [{ from: '2026-12-25', to: '2026-12-31' }] })
    expect(streaks(paused, today, log(['2026-12-24', '2026-12-31'])).current).toBe(2)
  })
  it('only counts scheduled days', () => {
    const mwf = habit({ schedule: { kind: 'weekdays', days: [1, 3, 5] } })
    expect(streaks(mwf, today, log(['2026-12-28', '2026-12-30', today])).current).toBe(3)
    const third = habit({ schedule: { kind: 'every', n: 3 } })
    expect(dayStatus(third, '2026-12-25', today, new Map())).toBe('missed')
    expect(dayStatus(third, '2026-12-26', today, new Map())).toBe('off')
  })
  it('needs the full minutes', () => {
    const m = habit({ type: 'minutes', target: 20 })
    expect(streaks(m, today, log(['2026-12-31'], { value: 19 })).current).toBe(0)
    expect(streaks(m, today, log(['2026-12-31'], { value: 20 })).current).toBe(1)
  })
  it('counts days since a slip for habits to quit', () => {
    const q = habit({ type: 'quit' })
    expect(streaks(q, today, new Map())).toEqual({ current: 10, best: 10 })
    expect(streaks(q, today, log(['2026-12-30'], { kind: 'slip' }))).toEqual({ current: 2, best: 8 })
    expect(streaks(q, today, log([today], { kind: 'slip' })).current).toBe(0)
  })
  it('leaves rest and open days out of the completion rate', () => {
    expect(completion([habit()], '2026-12-30', today, today, log(['2026-12-30']))).toBe(0.5)
    expect(completion([], '2026-12-30', today, today, new Map())).toBeNull()
  })
})

describe('repeating tasks', () => {
  it('always lands in the future', () => {
    expect(nextDue('2026-11-01', 'daily', today)).toBe('2027-01-02')
    expect(nextDue(today, 'weekdays', today)).toBe('2027-01-04')
    expect(nextDue(today, 'weekly', today)).toBe('2027-01-08')
    expect(nextDue('2026-12-31', 'monthly', today)).toBe('2027-01-31')
  })
})

describe('quick add', () => {
  it.each([
    ['gym tomorrow 6pm', { title: 'gym', due: '2027-01-02', time: '18:00' }],
    ['Call mum on sunday at 10:30', { title: 'Call mum', due: '2027-01-03', time: '10:30' }],
    ['rent 5 feb !high', { title: 'rent', due: '2027-02-05', priority: 3 }],
    ['taxes dec 31', { title: 'taxes', due: '2027-12-31' }],
    ['standup every weekday 9am', { title: 'standup', repeat: 'weekdays', due: undefined, time: '09:00' }],
    ['friday review', { title: 'review', due: '2027-01-08' }],
    ['lunch 12pm', { title: 'lunch', time: '12:00' }],
    ['yoga every monday', { title: 'yoga', repeat: 'weekly', due: '2027-01-04' }],
    ['dinner sat at 7pm', { title: 'dinner', due: '2027-01-02', time: '19:00' }],
    ['water plants in 3 days', { title: 'water plants', due: '2027-01-04' }],
  ])('reads "%s"', (text, want) => expect(parse(text, today)).toMatchObject(want))

  it.each(['Buy a monitor', 'Saturn book', 'read chapter 12', 'march on', 'feb 31 thing', 'buy 3 markers', 'decide 5 things', 'order 2 decks', 'read mark 10', 'Sat down with Bob', 'sun cream', 'meet at 25:00'])(
    'leaves "%s" alone', (text) => expect(parse(text, today)).toMatchObject({ title: text, matches: [] }))

  it('keeps words the user rejected', () =>
    expect(parse('Black Friday sale', today, ['due'])).toMatchObject({ title: 'Black Friday sale', due: undefined }))
})
