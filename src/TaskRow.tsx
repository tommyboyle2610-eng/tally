import { Bell, CalendarDays, Flag, ListChecks, NotebookText, Repeat as RepeatIcon } from 'lucide-react'
import { useState } from 'react'
import { completeTask, reopenTask } from './lib/actions'
import { clockNow, dayLabel, lateTime, timeLabel } from './lib/dates'
import { settingsOf, useStore } from './lib/store'
import { haptic } from './lib/device'
import type { List, Task } from './lib/types'
import { CheckBox, toast } from './ui'

export function toggleTask(t: Task) {
  if (t.done) {
    haptic.tick()
    reopenTask(t)
  } else {
    haptic.done()
    completeTask(t)
    toast(t.repeat === 'none' ? 'Task done' : 'Done. Next one is scheduled', () => reopenTask(t))
  }
}

export function TaskRow({ task: t, today, lists, showDay = true, showTime = true, onOpen }: { task: Task; today: string; lists: List[]; showDay?: boolean; showTime?: boolean; onOpen: () => void }) {
  // Shows the tick while the finished row animates out; the data is already saved.
  const [tick, setTick] = useState(false)
  const list = lists.find((l) => l.id === t.listId)
  const late = !t.done && t.due !== null && t.due < today
  const { dayEnd } = settingsOf(useStore())
  const passed = !t.done && t.due === today && t.time !== null && lateTime(t.time, dayEnd) < clockNow(dayEnd)
  const subs = t.subtasks.length
  const day = t.due && (showDay || late) ? dayLabel(t.due, today) : ''
  const when = [day, showTime && t.time && timeLabel(t.time)].filter(Boolean).join(', ')
  return (
    <div className="task" data-done={t.done}>
      <CheckBox on={t.done || tick} priority={t.priority} label={`${t.done ? 'Reopen' : 'Complete'} ${t.title}`} onClick={() => {
        if (!t.done) {
          setTick(true)
          setTimeout(() => setTick(false), 400)
        }
        toggleTask(t)
      }} />
      <button type="button" className="body" onClick={onOpen}>
        <div className="title">{t.title}</div>
        {(when || list || subs > 0 || t.repeat !== 'none' || t.notes || (t.priority > 0 && !t.done)) && (
          <div className="meta">
            {when && <span className={late || passed ? 'late' : ''}><CalendarDays size={15} />{when}</span>}
            {t.remind && !t.done && <Bell size={15} aria-label="Reminder on" />}
            {t.repeat !== 'none' && <RepeatIcon size={15} aria-label="Repeats" />}
            {t.priority > 0 && !t.done && <span className={t.priority === 3 ? 'late' : ''}><Flag size={15} />{['', 'Low', 'Medium', 'High'][t.priority]}</span>}
            {subs > 0 && <span className="num"><ListChecks size={15} />{t.subtasks.filter((s) => s.done).length}/{subs}</span>}
            {t.notes && <NotebookText size={15} aria-label="Has notes" />}
            {list && <span><i className="dot" style={{ background: list.color }} />{list.name}</span>}
          </div>
        )}
      </button>
    </div>
  )
}
