import { ArrowDown, ArrowUp, Check, Moon, Pause, Play, Trash2 } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { orderAt, removeWithUndo, setEntry } from './lib/actions'
import { addDays, dayLabel, timeLabel, toDate } from './lib/dates'
import { haptic } from './lib/device'
import { dayStatus, entryId, isPaused, shareToday, streaks, isScheduled } from './lib/habits'
import { askForReminders } from './lib/notify'
import { getState, patch, put, uid, useStore } from './lib/store'
import { HUES, hueOf, type Habit } from './lib/types'
import { Emblem } from './ThemeArt'
import { Chips, Sheet, Tally, themeNow, toast, Toggle } from './ui'

const WEEK: [number, string, string][] = [[1, 'M', 'Monday'], [2, 'T', 'Tuesday'], [3, 'W', 'Wednesday'], [4, 'T', 'Thursday'], [5, 'F', 'Friday'], [6, 'S', 'Saturday'], [0, 'S', 'Sunday']]

export const blankHabit = (today: string): Habit => ({
  id: uid(), name: '', type: 'check', target: 20, schedule: { kind: 'daily' }, start: today, remindAt: null, pauses: [], order: Date.now(), hue: getState().habits.length % HUES,
})

export const scheduleLabel = (h: Habit) => {
  const s = h.schedule
  if (h.type === 'quit') return 'Quitting'
  const mins = h.type === 'minutes' ? `${h.target} min, ` : ''
  if (s.kind === 'every') return `${mins}${mins ? 'every' : 'Every'} ${s.n} days`
  if (s.kind === 'weekdays') return mins + WEEK.filter(([d]) => s.days.includes(d)).map(([, , n]) => n.slice(0, 3)).join(', ')
  return `${mins}${mins ? 'every' : 'Every'} day`
}

/** The form fields, shared by the sheet and the setup intro. */
export function HabitFields({ h, set, error, focus }: { h: Habit; set: (p: Partial<Habit>) => void; error?: string; focus?: boolean }) {
  const s = h.schedule
  return (
    <>
      <div className="field">
        <label htmlFor="habit-name">Habit</label>
        <input id="habit-name" data-first={focus || undefined} className="input" value={h.name} maxLength={200} placeholder={h.type === 'quit' ? 'No smoking' : 'Read before bed'} onChange={(e) => set({ name: e.target.value })} enterKeyHint="done" autoComplete="off" />
        {error && !h.name.trim() && <div className="error" role="alert">{error}</div>}
      </div>
      <Chips label="Track by" value={h.type} onChange={(type) => set({ type })} options={[['check', 'Done or not'], ['minutes', 'Minutes'], ['quit', 'Quitting']]} />
      {h.type === 'minutes' && (
        <div className="field">
          <label htmlFor="target">Minutes each time</label>
          <input id="target" className="input num" type="number" inputMode="numeric" min={1} max={1440} value={h.target || ''} onChange={(e) => set({ target: Math.min(1440, Math.max(0, Math.round(Number(e.target.value)))) })} />
        </div>
      )}
      {h.type !== 'quit' && (
        <Chips label="How often" value={s.kind} options={[['daily', 'Every day'], ['weekdays', 'Chosen days'], ['every', 'Every few days']]}
          onChange={(kind) => set({ schedule: kind === 'daily' ? { kind } : kind === 'every' ? { kind, n: 2 } : { kind, days: [1, 3, 5] } })} />
      )}
      {h.type !== 'quit' && s.kind === 'weekdays' && (
        <div className="week" role="group" aria-label="Days">
          {WEEK.map(([d, short, name]) => {
            const on = s.days.includes(d)
            return (
              <button type="button" key={d} className="chip" style={{ padding: 0, placeItems: 'center', fontSize: 16, color: on ? undefined : 'var(--text)' }} aria-pressed={on} aria-label={name}
                onClick={() => { haptic.tick(); set({ schedule: { kind: 'weekdays', days: on ? s.days.filter((x) => x !== d) : [...s.days, d] } }) }}>{short}</button>
            )
          })}
        </div>
      )}
      {error && h.name.trim() && <div className="error" role="alert">{error}</div>}
      {h.type !== 'quit' && s.kind === 'every' && (
        <Chips label="Repeat every" value={s.n} onChange={(n) => set({ schedule: { kind: 'every', n } })} options={[2, 3, 4, 5, 7, 14].map((n) => [n, `${n} days`])} />
      )}
    </>
  )
}

const fields = (h: Habit) => JSON.stringify([h.name, h.type, h.target, h.schedule, h.remindAt])

export const habitError = (h: Habit) => {
  if (!h.name.trim()) return 'Give the habit a name.'
  if (h.schedule.kind === 'weekdays' && !h.schedule.days.length && h.type !== 'quit') return 'Choose at least one day.'
  if (h.type === 'minutes' && h.target < 1) return 'Set at least 1 minute.'
  return ''
}

/** Clears settings hidden by the chosen type, which would otherwise linger or be refused by the sync rules. */
export const tidyHabit = (h: Habit, today: string): Habit => ({
  ...h, name: h.name.trim(), target: Math.max(1, h.target),
  ...(h.type === 'quit' && { schedule: { kind: 'daily' as const }, pauses: h.pauses.map((p) => ({ ...p, to: p.to ?? today })) }),
})

export function HabitSheet({ draft, habit: opened, today, siblings = [], onClose }: { draft?: Habit; habit?: Habit; today: string; siblings?: Habit[]; onClose: (draft?: Habit) => void }) {
  const store = useStore()
  const theme = themeNow.use()
  // Pausing or a change from another phone updates the habit while this is open.
  const habit = opened && (store.habits.find((x) => x.id === opened.id) ?? opened)
  const [h, setH] = useState<Habit>(() => draft ?? habit ?? blankHabit(today))
  const [clean] = useState(() => fields(habit ?? blankHabit(today)))
  const dirty = fields(h) !== clean
  const [error, setError] = useState('')
  const set = (p: Partial<Habit>) => { setH((x) => ({ ...x, ...p })); setError('') }
  const entries = useMemo(() => new Map(store.entries.map((e) => [e.id, e])), [store.entries])

  const save = () => {
    const problem = habitError(h)
    if (problem) return setError(problem)
    put('habits', tidyHabit(h, today))
    haptic.tick()
    if (!habit) toast('Habit added')
    onClose()
  }
  const ids = new Set(siblings.map((s) => s.id))
  const live = store.habits.filter((s) => ids.has(s.id)).sort((a, b) => a.order - b.order)
  const index = live.findIndex((s) => s.id === habit?.id)
  const shift = (by: -1 | 1) => {
    const next = [...live]
    const [me] = next.splice(index, 1)
    next.splice(index + by, 0, me)
    const order = orderAt(next, index + by)
    haptic.tick()
    patch('habits', { id: me.id, order })
    set({ order })
  }
  const timeRef = useRef<HTMLInputElement>(null)
  const paused = isPaused(h, today)
  const togglePause = () => {
    const pauses = paused
      ? h.pauses.map((p) => (p.to === null ? { ...p, to: today } : p)).filter((p) => p.to !== p.from)
      : [...h.pauses, { from: today, to: null }]
    set({ pauses })
    patch('habits', { id: h.id, pauses })
    haptic.tick()
    toast(paused ? 'Habit resumed' : run?.current ? 'Paused. Your streak is safe' : 'Paused until you resume it')
  }
  const run = habit && streaks(habit, today, entries)
  const todayEntry = entries.get(entryId(h.id, today))
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6))

  return (
    <Sheet
      title={habit ? habit.name : 'New habit'} dirty={dirty} onClose={() => onClose(dirty ? h : undefined)}
      foot={
        <>
          {habit && <button type="button" className="btn danger" aria-label="Delete habit" onClick={() => { haptic.warn(); toast('Habit deleted', removeWithUndo('habits', habit.id)); onClose() }}><Trash2 /></button>}
          <button type="button" className="btn primary" onClick={save}>{habit ? 'Save habit' : 'Add habit'}</button>
        </>
      }
    >
      {habit && run && (
        <>
          <div className="row" data-hue={hueOf(habit)} style={{ justifyContent: 'space-between', minHeight: 44 }}>
            <Emblem theme={theme} hue={hueOf(habit)} quit={habit.type === 'quit'} part={shareToday(habit, today, entries)} />
            <Tally count={run.current} max={20} />
            <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
              <div className="num" style={{ fontWeight: 800 }}>{run.current} {habit.type === 'quit' ? (run.current === 1 ? 'day clean' : 'days clean') : 'in a row'}</div>
              <div className="small muted num">Best {run.best}</div>
            </div>
          </div>
          <div className="field">
            <span className="label">{habit.type === 'quit' ? 'Last 7 days. Tap a day you slipped.' : 'Last 7 days. Tap to change: done, rest day, not done.'}</span>
            <div className="week">
              {days.map((d) => {
                const e = entries.get(entryId(habit.id, d))
                const s = habit.type === 'quit' ? (e?.kind === 'slip' ? 'slip' : d < habit.start ? 'off' : 'done') : dayStatus(habit, d, today, entries)
                const words = { done: habit.type === 'quit' ? 'clean' : 'done', slip: 'slipped', missed: 'not done', pending: 'open', rest: 'rest day', off: 'not scheduled' }[s]
                return (
                  <div key={d}>
                    <button type="button" className="pipday" data-s={s} disabled={d < habit.start} aria-label={`${dayLabel(d, today)}, ${words}`}
                      onClick={() => {
                        haptic.tick()
                        if (habit.type === 'quit') setEntry(habit, d, s === 'slip' ? null : { value: 1, kind: 'slip' })
                        else if (s === 'done' && isScheduled(habit, d)) setEntry(habit, d, { value: 0, kind: 'rest' })
                        else setEntry(habit, d, s === 'done' || s === 'rest' ? null : { value: habit.type === 'minutes' ? habit.target : 1, kind: 'log' })
                      }}>{s === 'done' ? <Check size={18} strokeWidth={3.5} /> : s === 'rest' && <Moon size={18} />}</button>
                    {toDate(d).toLocaleDateString([], { weekday: 'narrow' })}
                  </div>
                )
              })}
            </div>
          </div>
          {habit.type !== 'quit' && (
            <div className="row">
              <button type="button" className="btn slim grow" aria-pressed={todayEntry?.kind === 'rest'} disabled={paused}
                onClick={() => { haptic.tick(); setEntry(habit, today, todayEntry?.kind !== 'rest' ? { value: todayEntry?.value ?? 0, kind: 'rest' } : todayEntry.value > 0 ? { value: todayEntry.value, kind: 'log' } : null) }}>
                {todayEntry?.kind === 'rest' ? 'Undo rest day' : 'Rest today'}
              </button>
              <button type="button" className="btn slim grow" onClick={togglePause}>{paused ? <><Play size={18} />Resume</> : <><Pause size={18} />Pause</>}</button>
            </div>
          )}
        </>
      )}
      <HabitFields h={h} set={set} error={error} focus={!habit} />
      <div className="field">
        <div className="setting">
          <span>{h.remindAt ? `Remind me at ${timeLabel(h.remindAt)}` : 'Remind me'}</span>
          <Toggle on={h.remindAt !== null} label="Reminder"
            onChange={async (on) => {
              if (on && !(await askForReminders())) return toast('Turn on notifications for Tally in Android settings')
              set({ remindAt: on ? (/morning|breakfast/i.test(h.name) ? '08:00' : '20:00') : null })
              if (on) setTimeout(() => timeRef.current?.scrollIntoView({ block: 'center' }), 50)
            }} />
        </div>
        {h.remindAt && <input ref={timeRef} type="time" className="input" aria-label="Reminder time" value={h.remindAt} onChange={(e) => e.target.value && set({ remindAt: e.target.value })} />}
      </div>
      {index >= 0 && live.length > 1 && (
        <div className="row">
          <button type="button" className="btn slim grow" disabled={index === 0} onClick={() => shift(-1)}><ArrowUp size={18} />Move up</button>
          <button type="button" className="btn slim grow" disabled={index === live.length - 1} onClick={() => shift(1)}><ArrowDown size={18} />Move down</button>
        </div>
      )}
    </Sheet>
  )
}
