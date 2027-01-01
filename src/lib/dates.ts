const pad = (n: number) => String(n).padStart(2, '0')

/** Local calendar day as YYYY-MM-DD. */
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** The day a moment belongs to when days run on until `dayEnd` o'clock. */
export const dayOf = (d: Date, dayEnd: number) => {
  const x = new Date(d)
  if (x.getHours() < dayEnd) x.setDate(x.getDate() - 1)
  return iso(x)
}

/** Writes a time before `dayEnd` as 24:30 rather than 00:30, so it sorts and schedules at the end of its day. */
export const lateTime = (time: string, dayEnd: number) => {
  const h = Number(time.slice(0, 2))
  return h < dayEnd ? `${h + 24}${time.slice(2)}` : time
}

/** The time of day now, written the same way. */
export const clockNow = (dayEnd: number) => {
  const d = new Date()
  return lateTime(`${pad(d.getHours())}:${pad(d.getMinutes())}`, dayEnd)
}

/** Noon avoids daylight-saving shifts when stepping by days. */
export const toDate = (day: string) => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d, 12)
}

export const addDays = (day: string, n: number) => {
  const d = toDate(day)
  d.setDate(d.getDate() + n)
  return iso(d)
}

/** The next date that falls on `anchor`, or on the month's last day when the month is too short. */
export const nextMonthly = (day: string, anchor: number) => {
  const d = toDate(day)
  const inMonth = (m: number) => {
    const last = new Date(d.getFullYear(), m + 1, 0).getDate()
    return iso(new Date(d.getFullYear(), m, Math.min(anchor, last), 12))
  }
  const here = inMonth(d.getMonth())
  return here > day ? here : inMonth(d.getMonth() + 1)
}

export const daysBetween = (a: string, b: string) => {
  const [y1, m1, d1] = a.split('-').map(Number)
  const [y2, m2, d2] = b.split('-').map(Number)
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000)
}

export const weekday = (day: string) => toDate(day).getDay()

/** Monday of the week containing `day`. */
export const weekStart = (day: string) => addDays(day, -((weekday(day) + 6) % 7))

export const at = (day: string, time: string) => {
  const d = toDate(day)
  const [h, m] = time.split(':').map(Number)
  d.setHours(h, m, 0, 0)
  return d
}

/** When a task's reminder goes off. */
export const remindAt = (due: string, time: string, before: number, dayEnd: number) => new Date(+at(due, lateTime(time, dayEnd)) - before * 60_000)

export const timeLabel = (time: string) =>
  at('2000-01-01', time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

/** For use inside a sentence: "today", but still "27 Dec". */
export const dayInline = (day: string, today: string) =>
  Math.abs(daysBetween(today, day)) <= 1 ? dayLabel(day, today).toLowerCase() : dayLabel(day, today)

export const dayLabel = (day: string, today: string) => {
  const n = daysBetween(today, day)
  if (n === 0) return 'Today'
  if (n === 1) return 'Tomorrow'
  if (n === -1) return 'Yesterday'
  const d = toDate(day)
  if (n > 1 && n < 7) return d.toLocaleDateString([], { weekday: 'long' })
  const sameYear = day.slice(0, 4) === today.slice(0, 4)
  return d.toLocaleDateString([], { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) })
}
