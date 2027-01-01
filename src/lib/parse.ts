import { addDays, iso, weekday } from './dates'
import type { Repeat, Task } from './types'

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const dayRe = '(sunday|monday|tuesday|wednesday|thursday|friday|saturday|mon|tues?|thu(?:rs)?|fri)'
// These abbreviations are also words ("sat down"), so they need a hint that a day is meant.
const shortDay = '(?:(?:on |next )(sat|sun|wed)|(sat|sun|wed)(?= at | \\d|$))'
const monthRe = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)'

export type Field = 'due' | 'time' | 'repeat' | 'priority'
export interface Match { field: Field; start: number; end: number; text: string }
export interface Parsed extends Partial<Pick<Task, 'due' | 'time' | 'repeat' | 'priority'>> {
  title: string
  matches: Match[]
}

const nextWeekday = (name: string, today: string) => {
  const target = DAYS.findIndex((d) => d.startsWith(name.toLowerCase().slice(0, 3)))
  return addDays(today, (target - weekday(today) + 7) % 7 || 7)
}

const monthDay = (month: string, day: string, today: string) => {
  const m = MONTHS.indexOf(month.toLowerCase().slice(0, 3))
  const year = Number(today.slice(0, 4))
  const make = (y: number) => new Date(y, m, Number(day), 12)
  if (make(year).getMonth() !== m) return null
  const d = iso(make(year))
  return d < today ? iso(make(year + 1)) : d
}

const clock = (h: string, m: string | undefined, half: string | undefined) => {
  let hour = Number(h)
  const min = Number(m ?? 0)
  if (half ? hour < 1 || hour > 12 : hour > 23) return null
  if (min > 59) return null
  if (half) hour = (hour % 12) + (half.toLowerCase().startsWith('p') ? 12 : 0)
  return `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`
}

type Rule = [Field, RegExp, (m: RegExpMatchArray, today: string) => string | number | null]
const re = (s: string) => new RegExp(`(?<![\\p{L}\\p{N}])${s}(?![\\p{L}\\p{N}])`, 'iu')

const rules: Rule[] = [
  ['repeat', re('(?:every ?day|daily)'), () => 'daily'],
  ['repeat', re('every weekday'), () => 'weekdays'],
  ['repeat', re('(?:every week|weekly)'), () => 'weekly'],
  ['repeat', re('(?:every month|monthly)'), () => 'monthly'],
  // Takes only "every", leaving the weekday itself to set the first date.
  ['repeat', re(`every(?= ${dayRe}(?!\\p{L}))`), () => 'weekly'],
  ['due', re('(?:on )?(?:today|tonight)'), (_, t) => t],
  ['due', re('(?:tomorrow|tmrw?)'), (_, t) => addDays(t, 1)],
  ['due', re('next week'), (_, t) => addDays(t, 7)],
  ['due', re('in (\\d{1,3}) days?'), (m, t) => addDays(t, Number(m[1]))],
  ['due', re(`(?:on )?(\\d{1,2})(?:st|nd|rd|th)? ${monthRe}`), (m, t) => monthDay(m[2], m[1], t)],
  ['due', re(`(?:on )?${monthRe} (\\d{1,2})(?:st|nd|rd|th)?`), (m, t) => monthDay(m[1], m[2], t)],
  ['due', re(`(?:on |next )?${dayRe}`), (m, t) => nextWeekday(m[1], t)],
  ['due', re(shortDay), (m, t) => nextWeekday(m[1] ?? m[2], t)],
  ['time', re('(?:at )?(\\d{1,2})(?:[:.](\\d{2}))? ?([ap]\\.?m)'), (m) => clock(m[1], m[2], m[3])],
  ['time', re('(?:at )?(\\d{1,2}):(\\d{2})'), (m) => clock(m[1], m[2], undefined)],
  ['priority', /(?<!\S)!(high|medium|low)(?!\S)/i, (m) => ({ high: 3, medium: 2, low: 1 })[m[1].toLowerCase()]!],
]

/** Reads dates, times, repeats and !priority out of free text. Fields in `ignore` stay as plain words. */
export function parse(text: string, today: string, ignore: Field[] = []): Parsed {
  const matches: Match[] = []
  const found: Partial<Record<Field, string | number>> = {}
  for (const [field, regex, read] of rules) {
    if (field in found || ignore.includes(field)) continue
    const m = text.match(regex)
    if (!m) continue
    const start = m.index!
    const end = start + m[0].length
    if (matches.some((x) => start < x.end && end > x.start)) continue
    const value = read(m, today)
    if (value === null) continue
    found[field] = value
    matches.push({ field, start, end, text: m[0] })
  }
  matches.sort((a, b) => a.start - b.start)
  let title = text
  for (const m of [...matches].reverse()) title = title.slice(0, m.start) + title.slice(m.end)
  return {
    title: title.replace(/\s+/g, ' ').trim(),
    matches,
    due: found.due as string | undefined,
    time: found.time as string | undefined,
    repeat: found.repeat as Repeat | undefined,
    priority: found.priority as Task['priority'] | undefined,
  }
}
