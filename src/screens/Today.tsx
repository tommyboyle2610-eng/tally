import { ChevronRight, Moon, Plus, Settings as Gear, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { setEntry } from '../lib/actions'
import { dayOf, daysBetween, timeLabel, toDate, weekday } from '../lib/dates'
import { haptic } from '../lib/device'
import { dayCount, dayStatus, entryId, isMet, streaks } from '../lib/habits'
import { patch, saveSettings, settingsOf, useStore } from '../lib/store'
import type { Habit, Task } from '../lib/types'
import { SortableList } from '../SortableList'
import { MinutesSheet, SweepSheet } from '../SmallSheets'
import { TaskRow, toggleTask } from '../TaskRow'
import { Hero } from '../ThemeArt'
import { toast } from '../ui'
import { HabitsToday } from '../HabitTiles'
import type { Nav } from '../App'

const LATE_ASKED = 'tally-late-asked'
const MILESTONES = [5, 10, 25, 50, 100, 200, 365]

export function Today({ now, today, nav }: { now: Date; today: string; nav: Nav }) {
  const s = useStore()
  const { tone, theme, dayEnd } = settingsOf(s)
  const [minutes, setMinutes] = useState<Habit | null>(null)
  const [sweep, setSweep] = useState(false)
  const [burst, setBurst] = useState('')
  const entries = useMemo(() => new Map(s.entries.map((e) => [e.id, e])), [s.entries])

  const habits = useMemo(
    () => s.habits.filter((h) => h.type === 'quit' || ['done', 'pending', 'rest'].includes(dayStatus(h, today, today, entries))).sort((a, b) => a.order - b.order),
    [s.habits, entries, today],
  )
  const open = s.tasks.filter((t) => !t.done && t.due !== null && t.due <= today).sort((a, b) => a.order - b.order)
  const done = s.tasks.filter((t) => t.done && t.doneAt && dayOf(new Date(t.doneAt), dayEnd) === today).sort((a, b) => b.doneAt! - a.doneAt!)
  const late = open.filter((t) => t.due! < today)
  const { finished, total } = dayCount(s.habits, s.tasks, today, entries, dayEnd)
  const [finale, setFinale] = useState(false)
  const before = useRef(finished)
  useEffect(() => {
    const more = finished > before.current
    before.current = finished
    if (!more || finished < total || tone === 'silent') return
    haptic.cheer()
    scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    setFinale(true)
    const t = setTimeout(() => setFinale(false), 1800)
    return () => { clearTimeout(t); setFinale(false) }
  }, [finished, total])
  // Offered once, at the moment it matters: after midnight, when a tick would land on the new day.
  const [asked, setAsked] = useState(() => localStorage.getItem(LATE_ASKED) !== null)
  const answer = (stay: boolean) => {
    haptic.tick()
    localStorage.setItem(LATE_ASKED, '1')
    setAsked(true)
    if (!stay) return
    saveSettings({ dayEnd: 4 })
    toast(`Your day now ends at ${timeLabel('04:00')}`, () => saveSettings({ dayEnd: 0 }))
  }
  const evening = now.getHours() >= 18 || now.getHours() < dayEnd
  const offerSweep = open.length > 0 && (evening || late.length > 0)

  const celebrate = (h: Habit) => {
    haptic.done()
    if (tone === 'silent') return
    setBurst(h.id)
    setTimeout(() => setBurst(''), 800)
    // Today's entry isn't in `entries` yet, so this streak is one behind.
    const run = streaks(h, today, entries).current + 1
    if (tone === 'motivating' && MILESTONES.includes(run)) {
      haptic.cheer()
      toast(`${run} in a row on ${h.name}`)
    }
  }
  const tap = (h: Habit) => {
    if (h.type === 'quit') return nav.editHabit(h)
    if (h.type === 'minutes') return setMinutes(h)
    if (isMet(h, entries.get(entryId(h.id, today)))) {
      haptic.tick()
      const before = entries.get(entryId(h.id, today))!
      setEntry(h, today, null)
      toast(`${h.name} is not done`, () => setEntry(h, today, { value: before.value, kind: 'log' }))
    } else {
      setEntry(h, today, { value: 1, kind: 'log' })
      celebrate(h)
    }
  }

  return (
    <div className="screen today">
      <header>
        <div>
          <h1>{toDate(today).toLocaleDateString([], { weekday: 'long' })}</h1>
          <div className="muted">{toDate(today).toLocaleDateString([], { day: 'numeric', month: 'long' })}{total > 0 && <span className="num">, {finished} of {total} done</span>}</div>
        </div>
        <button className="icon-btn" aria-label="Settings" onClick={nav.settings}><Gear /></button>
      </header>

      {!dayEnd && !asked && now.getHours() < 4 && s.habits.some((h) => h.start < today) && (
        <div className="banner">
          <div className="grow"><div style={{ fontWeight: 800 }}>Still up?</div><div className="small muted">Tally can count the hours before {timeLabel('04:00')} as the day before.</div></div>
          <button className="btn slim primary" onClick={() => answer(true)}>Turn on</button>
          <button className="icon-btn" aria-label="Not now" onClick={() => answer(false)}><X /></button>
        </div>
      )}
      <div className="cols">
      <div>
      <Hero theme={theme} finished={finished} total={total} finale={finale} />
      <HabitsToday theme={theme} habits={habits} today={today} entries={entries} burst={burst} onTap={tap} />
      {!habits.length && (
        <div className="empty">
          <div>{s.habits.length ? 'No habits are scheduled today.' : 'Habits you add show up here, one tap each.'}</div>
          {!s.habits.length && <button className="btn slim primary" onClick={nav.addHabit}><Plus size={20} />Add a habit</button>}
        </div>
      )}

      </div>
      <div>
      {weekday(today) === 0 && s.habits.some((h) => daysBetween(h.start, today) >= 3) && (
        <button className="banner" onClick={() => nav.go('progress')}>
          <div className="grow"><div style={{ fontWeight: 800 }}>Your week in review</div><div className="small muted">What went well and what slipped</div></div><ChevronRight />
        </button>
      )}
      {offerSweep && (
        <button className="banner" onClick={() => setSweep(true)}>
          <Moon /><div className="grow"><div style={{ fontWeight: 800 }}>{late.length && !evening ? 'Sort out overdue tasks' : 'Evening sweep'}</div>
            <div className="small muted num">{open.length === 1 ? '1 task still open' : `${open.length} tasks still open`}</div></div><ChevronRight />
        </button>
      )}

      <section className="section">
        <div className="section-head">
          <h2>Tasks</h2>
          {tone === 'strict' && late.length > 0 && <span className="late small num">{late.length} overdue</span>}
        </div>
        {open.length > 0 && (
          <SortableList<Task> items={open} onMove={(t, order) => patch('tasks', { id: t.id, order })} onSwipe={toggleTask}
            render={(t) => <TaskRow task={t} today={today} lists={s.lists} showDay={false} onOpen={() => nav.editTask(t, open)} />} />
        )}
        {!open.length && (
          <div className="empty">
            <div>{done.length ? 'Everything for today is done.' : 'Nothing due today.'}</div>
            <button className="btn slim" onClick={nav.addTask}><Plus size={20} />Add a task</button>
          </div>
        )}
      </section>
      {done.length > 0 && (
        <section className="section">
          <div className="section-head"><h2>Done today</h2><span className="muted num">{done.length}</span></div>
          <ul className="list">{done.map((t) => <li key={t.id} className="card"><TaskRow task={t} today={today} lists={s.lists} showDay={false} onOpen={() => nav.editTask(t)} /></li>)}</ul>
        </section>
      )}
      </div>
      </div>
      {nav.layer(minutes && <MinutesSheet habit={minutes} today={today} value={entries.get(entryId(minutes.id, today))?.value ?? 0} onMet={() => setTimeout(() => celebrate(minutes), 200)} onClose={() => setMinutes(null)} />)}
      {nav.layer(sweep && <SweepSheet tasks={open} today={today} onClose={() => setSweep(false)} />)}
    </div>
  )
}
