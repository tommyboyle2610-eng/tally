import { Trash2 } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { completeTask, orderByTime, removeWithUndo, reopenTask, setEntry } from './lib/actions'
import { addDays, dayInline, toDate } from './lib/dates'
import { haptic } from './lib/device'
import { getState, patch, put, settingsOf, uid } from './lib/store'
import type { Habit, List, Task } from './lib/types'
import { Sheet, sheetSpring, toast } from './ui'

export function MinutesSheet({ habit, today, value, onMet, onClose }: { habit: Habit; today: string; value: number; onMet: () => void; onClose: () => void }) {
  const [n, setN] = useState(value)
  const add = (by: number) => { haptic.tick(); setN((x) => Math.min(1440, Math.max(0, x + by))) }
  return (
    <Sheet title={habit.name} onClose={onClose}
      foot={<button type="button" className="btn primary" onClick={() => {
        setEntry(habit, today, n > 0 ? { value: n, kind: 'log' } : null)
        if (n >= habit.target && value < habit.target) onMet()
        else haptic.tick()
        onClose()
      }}>Save minutes</button>}>
      <div className="field">
        <label htmlFor="mins">Minutes today, out of {habit.target}</label>
        <input id="mins" className="input num" style={{ fontSize: 32, fontWeight: 800, textAlign: 'center', minHeight: 76 }} type="number" inputMode="numeric" min={0} max={1440} value={n || ''} placeholder="0"
          onChange={(e) => setN(Math.min(1440, Math.max(0, Math.round(Number(e.target.value)))))} />
      </div>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        {[-5, 5, 10].map((b) => <button type="button" key={b} className="btn slim grow num" aria-label={`${b > 0 ? 'Add' : 'Remove'} ${Math.abs(b)} minutes`} onClick={() => add(b)}>{b > 0 ? '+' : '−'}{Math.abs(b)}</button>)}
        <button type="button" className="btn slim grow" style={{ whiteSpace: 'nowrap', padding: '0 8px' }} onClick={() => { haptic.tick(); setN(habit.target) }}>All {habit.target}</button>
      </div>
    </Sheet>
  )
}

/** Goes through leftover tasks one at a time. The queue is fixed at opening so finished cards don't return. */
export function SweepSheet({ tasks, today, onClose }: { tasks: Task[]; today: string; onClose: () => void }) {
  const [queue] = useState(tasks)
  const [i, setI] = useState(0)
  const t = queue[i]
  // Undo lives in the sheet, because a message bar would cover the buttons for the next task.
  const [undo, setUndo] = useState<(() => void) | null>(null)
  const next = (revert: () => void) => {
    haptic.tick()
    if (i + 1 < queue.length) {
      setUndo(() => revert)
      return setI(i + 1)
    }
    haptic.cheer()
    toast('Sweep finished', revert)
    onClose()
  }
  const move = (due: string) => {
    // Moving one occurrence of a monthly task shouldn't move the whole series.
    const { dayEnd } = settingsOf(getState())
    patch('tasks', { id: t.id, due, order: orderByTime({ ...t, due }, getState().tasks, dayEnd), monthDay: t.repeat === 'monthly' ? (t.monthDay ?? toDate(t.due!).getDate()) : null })
    next(() => patch('tasks', { id: t.id, due: t.due, order: t.order, monthDay: t.monthDay }))
  }
  return (
    <Sheet title={`Evening sweep, ${i + 1} of ${queue.length}`} onClose={onClose}>
      <div aria-live="polite" style={{ overflow: 'hidden', minHeight: 108, display: 'grid', alignItems: 'center' }}>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div key={t.id} initial={{ x: 80, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -80, opacity: 0, transition: { duration: 0.14 } }} transition={sheetSpring}>
            <div style={{ fontSize: 24, fontWeight: 800, lineHeight: 1.2, overflowWrap: 'anywhere' }}>{t.title}</div>
            <div className="muted">{t.due === today ? 'Due today' : `From ${dayInline(t.due!, today)}`}</div>
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="stack">
        <button type="button" className="btn wide" onClick={() => { completeTask(t); next(() => reopenTask(t)) }}>Already done</button>
        <button type="button" className="btn primary wide" onClick={() => move(addDays(today, 1))}>Tomorrow</button>
        <label className="btn wide" style={{ position: 'relative' }}>
          Pick a date
          <input type="date" key={t.id} aria-label="Pick a date" min={today} style={{ position: 'absolute', inset: 0, opacity: 0, width: '100%', height: '100%' }}
            onClick={(e) => e.currentTarget.showPicker?.()} onChange={(e) => e.target.value && move(e.target.value)} />
        </label>
        <div className="row">
          <button type="button" className="btn grow" onClick={() => next(() => {})}>Keep as is</button>
          <button type="button" className="btn danger grow" onClick={() => next(removeWithUndo('tasks', t.id))}>Drop it</button>
        </div>
        <button type="button" className="btn slim wide" disabled={!undo} onClick={() => { haptic.tick(); undo!(); setUndo(null); setI(i - 1) }}>Undo last</button>
      </div>
    </Sheet>
  )
}

const LIST_COLORS = { Amber: '#f2a93b', Blue: '#5cb8e6', Coral: '#f0806f', Green: '#57c795', Violet: '#a48ff5', Pink: '#e884b8', Slate: '#93a5bd' }

export function ListSheet({ list, onClose }: { list?: List; onClose: () => void }) {
  const [l, setL] = useState<List>(() => list ?? { id: uid(), name: '', color: LIST_COLORS.Amber, order: Date.now() })
  const [error, setError] = useState('')
  const save = () => {
    if (!l.name.trim()) return setError('Give the list a name.')
    put('lists', { ...l, name: l.name.trim() })
    haptic.tick()
    onClose()
  }
  return (
    <Sheet title={list ? 'Edit list' : 'New list'} onClose={onClose}
      foot={
        <>
          {list && <button type="button" className="btn danger" aria-label="Delete list" onClick={() => { haptic.warn(); toast('List deleted. Its tasks are kept', removeWithUndo('lists', list.id)); onClose() }}><Trash2 /></button>}
          <button type="button" className="btn primary" onClick={save}>{list ? 'Save list' : 'Add list'}</button>
        </>
      }>
      <div className="field">
        <label htmlFor="list-name">Name</label>
        <input id="list-name" data-first className="input" value={l.name} maxLength={60} placeholder="Errands" onChange={(e) => { setL({ ...l, name: e.target.value }); setError('') }} />
        {error && <div className="error" role="alert">{error}</div>}
      </div>
      <div role="radiogroup" aria-label="Color" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 44px)', gap: 16 }}>
        {Object.entries(LIST_COLORS).map(([name, c]) => (
          <button type="button" key={c} role="radio" aria-checked={c === l.color} aria-label={name} className="swatch" style={{ background: c, width: 44, height: 44, outline: c === l.color ? '3px solid var(--text)' : undefined, outlineOffset: 3 }} onClick={() => { haptic.tick(); setL({ ...l, color: c }) }} />
        ))}
      </div>
    </Sheet>
  )
}
