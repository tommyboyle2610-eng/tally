import { ArrowDown, ArrowUp, Plus, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { newTask, orderAt, orderByTime, removeWithUndo } from './lib/actions'
import { addDays, dayLabel, remindAt, timeLabel } from './lib/dates'
import { haptic } from './lib/device'
import { askForReminders } from './lib/notify'
import { parse, type Field } from './lib/parse'
import { patch, put, settingsOf, uid, useStore } from './lib/store'
import type { Repeat, Task } from './lib/types'
import { Chips, Sheet, toast, Toggle } from './ui'

const REPEATS: [Repeat, string][] = [['none', 'Never'], ['daily', 'Every day'], ['weekdays', 'Weekdays'], ['weekly', 'Every week'], ['monthly', 'Every month']]

const BEFORE: [number, string][] = [[0, 'On time'], [5, '5 min before'], [15, '15 min before'], [30, '30 min before'], [60, '1 hour before'], [1440, '1 day before']]

/** The same limit as firestore.rules. */
const MAX_STEPS = 100
export interface TaskDraft { t: Task; text: string }
const fields = ({ t, text }: TaskDraft) => JSON.stringify([text, t.due, t.time, t.priority, t.notes, t.subtasks, t.repeat, t.listId, t.remind, t.remindBefore ?? 0])

export function TaskSheet({ draft, task, today, listId = null, siblings = [], onClose }: { draft?: TaskDraft; task?: Task; today: string; listId?: string | null; siblings?: Task[]; onClose: (draft?: TaskDraft) => void }) {
  const store = useStore()
  const { taskDetail: detail, dayEnd } = settingsOf(store)
  const [t, setT] = useState<Task>(() => draft?.t ?? task ?? newTask({ listId, due: today }))
  const [text, setText] = useState(draft?.text ?? task?.title ?? '')
  const [clean] = useState(() => fields({ t: task ?? t, text: task?.title ?? '' }))
  const dirty = fields({ t, text }) !== clean || Boolean(draft)
  // A new task with a time reminds you unless you switch it off.
  const [chose, setChose] = useState(Boolean(draft?.t.remind))
  const remind = task || chose ? t.remind : true
  const [ignore, setIgnore] = useState<Field[]>([])
  const [sub, setSub] = useState('')
  const [error, setError] = useState('')
  const set = (p: Partial<Task>) => setT((x) => ({ ...x, ...p }))

  // Only new tasks read dates from the words; renaming an old task never moves it.
  const p = task ? { title: text.trim(), matches: [] } : parse(text, today, ignore)
  const due = p.due ?? t.due
  const time = p.time ?? t.time
  const repeat = p.repeat ?? t.repeat
  const priority = p.priority ?? t.priority

  // Only offers moments still ahead; one that has passed would never go off.
  const leads = time ? BEFORE.filter(([m]) => !m || +remindAt(due ?? today, time, m, dayEnd) > Date.now()) : []
  const remindBefore = leads.some(([m]) => m === t.remindBefore) ? t.remindBefore! : 0

  const save = () => {
    if (!p.title) return setError('Give the task a name.')
    const pending = sub.trim() ? [{ id: uid(), text: sub.trim(), done: false }] : []
    const needsDay = time !== null || repeat !== 'none'
    const day = due ?? (needsDay ? today : null)
    const moved = day !== (task?.due ?? null) || time !== (task?.time ?? null)
    put('tasks', {
      ...t, title: p.title.slice(0, 500), due: day, time, repeat, priority,
      monthDay: due === task?.due ? t.monthDay ?? null : null,
      subtasks: [...t.subtasks, ...pending].slice(0, MAX_STEPS), remind: remind && time !== null, remindBefore,
      ...(moved && { order: orderByTime({ ...t, due: day, time }, store.tasks, dayEnd) }),
    })
    haptic.tick()
    if (!task) toast(due && due !== today ? `Added for ${dayLabel(due, today)}` : 'Task added')
    onClose()
  }
  // Orders change with every press, so read them from the store rather than from when the sheet opened.
  const ids = new Set(siblings.map((s) => s.id))
  const live = store.tasks.filter((s) => ids.has(s.id)).sort((a, b) => a.order - b.order)
  const index = live.findIndex((s) => s.id === task?.id)
  const shift = (by: -1 | 1) => {
    const next = [...live]
    const [me] = next.splice(index, 1)
    next.splice(index + by, 0, me)
    const order = orderAt(next, index + by)
    haptic.tick()
    patch('tasks', { id: me.id, order })
    set({ order })
  }
  const ghost = p.matches.length
    ? p.matches.flatMap((m, i) => [text.slice(p.matches[i - 1]?.end ?? 0, m.start), <mark key={m.field}>{m.text}</mark>]).concat(text.slice(p.matches[p.matches.length - 1].end))
    : text
  const label: Record<Field, string> = {
    due: due ? dayLabel(due, today) : '', time: time ? timeLabel(time) : '',
    repeat: REPEATS.find((r) => r[0] === repeat)![1], priority: ['', 'Low', 'Medium', 'High'][priority],
  }

  return (
    <Sheet
      title={task ? 'Edit task' : 'New task'} dirty={dirty} onClose={() => onClose(dirty ? { t, text } : undefined)}
      foot={
        <>
          {task && (
            <button type="button" className="btn danger" aria-label="Delete task" onClick={() => { haptic.warn(); toast('Task deleted', removeWithUndo('tasks', task.id)); onClose() }}><Trash2 /></button>
          )}
          <button type="button" className="btn primary" onClick={save}>{task ? 'Save task' : 'Add task'}</button>
        </>
      }
    >
      <div className="field">
        <div className="quick">
          <div className="ghost" aria-hidden>{ghost}{'\u200b'}</div>
          <textarea
            data-first={task ? undefined : true} rows={1} value={text} aria-label="Task name" placeholder={task ? 'Task name' : 'Gym tomorrow 6pm'} enterKeyHint="done" maxLength={500}
            onChange={(e) => { setText(e.target.value.replace(/\n/g, ' ')); setError('') }}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); save() } }}
          />
        </div>
        {error && <div className="error" role="alert">{error}</div>}
        {p.matches.length > 0 && (
          <div className="chips">
            {p.matches.map((m) => (
              <button type="button" key={m.field} className="chip" aria-label={`Don't use "${m.text}" as ${label[m.field]}`} onClick={() => { haptic.tick(); setIgnore([...ignore, m.field]) }}>
                {label[m.field]}<X size={16} />
              </button>
            ))}
          </div>
        )}
      </div>

      {!p.due && (
        <div className="field">
          <Chips label="Day" value={t.due} onChange={(d) => set({ due: d })} options={[[today, 'Today'], [addDays(today, 1), 'Tomorrow'], [null, 'No date']]} />
          <input type="date" className="input" aria-label="Pick a date" value={t.due ?? ''} onChange={(e) => set({ due: e.target.value || null })} />
        </div>
      )}
      {detail !== 'bare' && !p.time && (
        <div className="field">
          <label htmlFor="time">Time</label>
          <div className="row">
            <input id="time" type="time" className="input grow" value={t.time ?? ''} onChange={(e) => set({ time: e.target.value || null })} />
            {t.time && <button type="button" className="icon-btn" aria-label="Clear time" onClick={() => set({ time: null })}><X /></button>}
          </div>
        </div>
      )}
      {time && (
        <div className="field">
        <div className="setting">
          <span>Remind me</span>
          <Toggle
            on={remind} label="Reminder"
            onChange={async (on) => {
              if (on && !(await askForReminders())) return toast('Turn on notifications for Tally in Android settings')
              setChose(true)
              set({ remind: on })
            }}
          />
        </div>
        {remind && <Chips label="When" value={remindBefore} onChange={(m) => set({ remindBefore: m })} options={leads} />}
        </div>
      )}
      {!time && due && detail !== 'bare' && (
        <div className="setting">
          <span>Remind me</span>
          <Toggle on={false} label="Reminder"
            onChange={async () => {
              if (!(await askForReminders())) return toast('Turn on notifications for Tally in Android settings')
              // A reminder needs a time, so start from a sensible one that is still ahead.
              const hour = due === today ? Math.min(23, Math.max(9, new Date().getHours() + 1)) : 9
              setChose(true)
              set({ remind: true, time: `${String(hour).padStart(2, '0')}:00` })
            }} />
        </div>
      )}
      {store.lists.length > 0 && (
        <Chips label="List" value={t.listId} onChange={(id) => set({ listId: id })}
          options={[[null, 'None'], ...[...store.lists].sort((a, b) => a.order - b.order).map((l): [string, React.ReactNode] => [l.id, <><i className="dot" style={{ background: l.color }} />{l.name}</>])]} />
      )}
      {detail !== 'bare' && !p.priority && (
        <Chips label="Priority" value={t.priority} onChange={(v) => set({ priority: v })} options={[[0, 'None'], [1, 'Low'], [2, 'Medium'], [3, 'High']]} />
      )}
      {detail === 'full' && !p.repeat && <Chips label="Repeat" value={t.repeat} onChange={(v) => set({ repeat: v })} options={REPEATS} />}
      {detail === 'full' && (
        <div className="field">
          <span className="label">Subtasks</span>
          {t.subtasks.map((s) => (
            <div className="row" key={s.id}>
              <button type="button" className="chip grow" style={{ whiteSpace: 'normal', justifyContent: 'start', textAlign: 'left' }} role="checkbox" aria-checked={s.done}
                onClick={() => { haptic.tick(); set({ subtasks: t.subtasks.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)) }) }}>{s.text}</button>
              <button type="button" className="icon-btn" aria-label={`Remove ${s.text}`} onClick={() => set({ subtasks: t.subtasks.filter((x) => x.id !== s.id) })}><X /></button>
            </div>
          ))}
          {t.subtasks.length >= MAX_STEPS ? <div className="small muted">A task holds up to {MAX_STEPS} steps.</div> : <form className="row" onSubmit={(e) => { e.preventDefault(); if (sub.trim()) { set({ subtasks: [...t.subtasks, { id: uid(), text: sub.trim(), done: false }] }); setSub('') } }}>
            <input className="input grow" aria-label="New subtask" placeholder="Add a step" value={sub} maxLength={300} onChange={(e) => setSub(e.target.value)} enterKeyHint="next" />
            <button className="icon-btn" aria-label="Add subtask"><Plus /></button>
          </form>}
        </div>
      )}
      {detail !== 'bare' && (
        <div className="field">
          <label htmlFor="notes">Notes</label>
          <textarea id="notes" className="input" value={t.notes} maxLength={10000} onChange={(e) => set({ notes: e.target.value })} />
        </div>
      )}
      {index >= 0 && live.length > 1 && (
        <div className="row">
          <button type="button" className="btn slim grow" disabled={index === 0} onClick={() => shift(-1)}><ArrowUp size={18} />Move up</button>
          <button type="button" className="btn slim grow" disabled={index === live.length - 1} onClick={() => shift(1)}><ArrowDown size={18} />Move down</button>
        </div>
      )}
    </Sheet>
  )
}
