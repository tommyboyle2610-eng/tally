import { useMemo } from 'react'
import { addDays, dayLabel, dayOf, toDate, weekday, weekStart } from '../lib/dates'
import { completion, dayStatus, isMet, shareToday, streaks } from '../lib/habits'
import { settingsOf, useStore } from '../lib/store'
import { hueOf } from '../lib/types'
import { Emblem, FirstLook } from '../ThemeArt'
import { Tally } from '../ui'

const WEEKS = 16
const pct = (n: number | null) => (n === null ? '–' : `${Math.round(n * 100)}%`)

export function Progress({ today }: { today: string }) {
  const s = useStore()
  const { tone, theme, dayEnd } = settingsOf(s)
  const view = useMemo(() => {
    const entries = new Map(s.entries.map((e) => [e.id, e]))
    const byId = new Map(s.habits.map((h) => [h.id, h]))
    const counts = new Map<string, number>()
    const bump = (d: string) => counts.set(d, (counts.get(d) ?? 0) + 1)
    for (const e of s.entries) {
      const h = byId.get(e.habitId)
      if (h && isMet(h, e)) bump(e.date)
    }
    for (const t of s.tasks) if (t.done && t.doneAt) bump(dayOf(new Date(t.doneAt), dayEnd))
    const first = addDays(weekStart(today), -7 * (WEEKS - 1))
    const grid = Array.from({ length: WEEKS * 7 }, (_, i) => addDays(first, i))
    const top = Math.max(1, ...grid.map((d) => counts.get(d) ?? 0))

    const rate = (from: string, to: string) => completion(s.habits, from, to, today, entries)
    const weeks = Array.from({ length: 8 }, (_, i) => {
      const from = addDays(weekStart(today), -7 * (7 - i))
      return rate(from, addDays(from, 6))
    })
    // Sunday recaps the week that is ending; any other day recaps the last full one.
    const recapFrom = weekday(today) === 0 ? weekStart(today) : addDays(weekStart(today), -7)
    const recapTo = addDays(recapFrom, 6)
    const perHabit = s.habits
      .filter((h) => h.type !== 'quit')
      .map((h) => {
        let done = 0
        let total = 0
        for (let d = recapFrom; d <= recapTo; d = addDays(d, 1)) {
          const st = dayStatus(h, d, today, entries)
          if (st === 'done') done++
          if (st === 'done' || st === 'missed') total++
        }
        return { h, done, total }
      })
      .filter((x) => x.total > 0)
      .sort((a, b) => b.done / b.total - a.done / a.total)
    const tasksDone = s.tasks.filter((t) => {
      const d = t.doneAt && dayOf(new Date(t.doneAt), dayEnd)
      return t.done && d && d >= recapFrom && d <= recapTo
    }).length
    const runs = s.habits.map((h) => ({ h, ...streaks(h, today, entries) })).sort((a, b) => b.current - a.current)
    return { entries, counts, grid, top, weeks, week: rate(addDays(today, -6), today), month: rate(addDays(today, -29), today), before: rate(addDays(today, -59), addDays(today, -30)), perHabit, tasksDone, runs, recapFrom, recapTo }
  }, [s.entries, s.habits, s.tasks, today, dayEnd])

  if (!s.habits.length && !s.tasks.some((t) => t.done))
    return (
      <div className="screen">
        <header><h1>Progress</h1></header>
        <FirstLook theme={theme}><div>Finish a task or a habit and your history starts here.</div></FirstLook>
      </div>
    )

  const best = view.perHabit[0]
  // Every habit that fell short, worst first, so a missed one is never hidden behind another.
  const short = view.perHabit.filter((x) => x.done < x.total && !(x === best && x.done > 0)).reverse()
  const trend = view.month !== null && view.before !== null ? Math.round((view.month - view.before) * 100) : null
  return (
    <div className="screen progress">
      <header><h1>Progress</h1></header>
      <section>
        <div className="small muted" style={{ marginBottom: 8 }}>Tasks and habits finished each day</div>
        <div className="heat" role="img" aria-label={`Activity over ${WEEKS} weeks. Busiest day: ${view.top} finished.`}>
          {view.grid.map((d) => {
            const n = view.counts.get(d) ?? 0
            return <i key={d} data-l={d > today ? 'x' : n ? Math.ceil((n / view.top) * 4) : 0} />
          })}
        </div>
        <div className="row small muted" style={{ justifyContent: 'space-between', marginTop: 8 }}><span>{dayLabel(view.grid[0], today)}</span><span className="row" style={{ gap: 6 }}>Less<span className="heat legend">{[0, 1, 2, 3, 4].map((l) => <i key={l} data-l={l} />)}</span>More</span><span>Today</span></div>
      </section>

      {(best || view.tasksDone > 0) && (
        <section className="section">
          <div className="section-head"><h2>{weekday(today) === 0 ? 'This week' : 'Last week'}</h2><span className="small muted">{new Intl.DateTimeFormat([], { day: 'numeric', month: 'short' }).formatRange(toDate(view.recapFrom), toDate(view.recapTo))}</span></div>
          <div className="empty recap">
            {best && best.done > 0 && <div><div className="small muted">Went well</div><div style={{ fontWeight: 800, overflowWrap: 'anywhere' }}>{best.h.name}, <span className="num">{best.done} of {best.total}</span></div></div>}
            {short.length > 0 && <div><div className="small muted">{tone === 'strict' ? 'Slipped' : 'Could use a nudge'}</div>{short.map((x) => <div key={x.h.id} style={{ fontWeight: 800, overflowWrap: 'anywhere' }}>{x.h.name}, <span className="num">{x.done} of {x.total}</span></div>)}</div>}
            <div><div className="small muted">Tasks finished</div><div className="num" style={{ fontWeight: 800 }}>{view.tasksDone}</div></div>
          </div>
        </section>
      )}

      {view.month !== null && (
        <section className="section">
          <div className="section-head"><h2>Habit completion</h2></div>
          <div className="row" style={{ alignItems: 'flex-end', flexWrap: 'wrap', gap: '12px 32px', marginBottom: 20 }}>
            <div><div className="figure num">{pct(view.week)}</div><div className="small muted">last 7 days</div></div>
            <div><div className="num" style={{ fontSize: 24, fontWeight: 800 }}>{pct(view.month)}</div><div className="small muted">last 30 days{trend ? `, ${trend > 0 ? 'up' : 'down'} from ${pct(view.before)}` : ''}</div></div>
          </div>
          <div className="bars" role="img" aria-label={`Weekly completion, oldest first: ${view.weeks.map(pct).join(', ')}`}>
            {view.weeks.map((w, i) => <div key={i} style={{ height: `${(w ?? 0) * 100}%`, opacity: w === null ? 0.3 : 1 }} />)}
          </div>
          <div className="row small muted" style={{ justifyContent: 'space-between', marginTop: 8 }}><span>8 weeks ago</span><span>This week</span></div>
        </section>
      )}

      {view.runs.length > 0 && (
        <section className="section">
          <div className="section-head"><h2>Streaks</h2></div>
          <ul className="list">
            {view.runs.map(({ h, current, best: top }) => (
              <li key={h.id} data-hue={hueOf(h)} className="card stack" style={{ padding: 16 }}>
                <div className="row"><Emblem theme={theme} hue={hueOf(h)} quit={h.type === 'quit'} part={shareToday(h, today, view.entries)} /><span className="grow" style={{ overflowWrap: 'anywhere' }}>{h.name}</span><span className="num"><b style={{ fontWeight: 800 }}>{current}</b> <span className="muted small">best {top}</span></span></div>
                {current > 0 && <Tally count={current} max={30} height={24} />}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
