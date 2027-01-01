import { Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { haptic } from '../lib/device'
import { patch, settingsOf, useStore } from '../lib/store'
import type { List, Task } from '../lib/types'
import { ListSheet } from '../SmallSheets'
import { SortableList } from '../SortableList'
import { TaskRow, toggleTask } from '../TaskRow'
import { FirstLook } from '../ThemeArt'
import type { Nav } from '../App'

const DONE_SHOWN = 30

export function Tasks({ today, nav, listId, setListId }: { today: string; nav: Nav; listId: string | null; setListId: (id: string | null) => void }) {
  const s = useStore()
  const [sheet, setSheet] = useState<List | 'new' | null>(null)
  const [showDone, setShowDone] = useState(false)
  const list = s.lists.find((l) => l.id === listId)
  const mine = s.tasks.filter((t) => !list || t.listId === list.id)
  const open = mine.filter((t) => !t.done).sort((a, b) => a.order - b.order)
  const done = mine.filter((t) => t.done).sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0))
  const byDay = (a: Task, b: Task) => a.due!.localeCompare(b.due!) || a.order - b.order
  const groups: [string, Task[]][] = [
    ['Overdue', open.filter((t) => t.due && t.due < today)],
    ['Today', open.filter((t) => t.due === today)],
    ['Upcoming', open.filter((t) => t.due && t.due > today).sort(byDay)],
    ['No date', open.filter((t) => !t.due)],
  ]
  return (
    <div className="screen">
      <header>
        <h1>Tasks</h1>
        {list && <button className="icon-btn" aria-label={`Edit list ${list.name}`} onClick={() => setSheet(list)}><Pencil size={20} /></button>}
      </header>
      <div className="chips scroll" role="group" aria-label="Lists">
        <button className="chip" aria-pressed={!list} onClick={() => { haptic.tick(); setListId(null) }}>All</button>
        {[...s.lists].sort((a, b) => a.order - b.order).map((l) => (
          <button key={l.id} className="chip" aria-pressed={l.id === listId} onClick={() => { haptic.tick(); setListId(l.id) }}><i className="dot" style={{ background: l.color }} />{l.name}</button>
        ))}
        <button className="chip" onClick={() => setSheet('new')}><Plus size={18} />New list</button>
      </div>
      {!open.length && (
        <FirstLook theme={settingsOf(s).theme}>
          <div>{list ? `${list.name} is empty.` : 'No open tasks.'}</div>
          <button className="btn slim" onClick={nav.addTask}><Plus size={20} />Add a task</button>
        </FirstLook>
      )}
      {groups.map(([name, items]) => items.length > 0 && (
        <section className="section" key={name}>
          <div className="section-head"><h2>{name}</h2><span className="muted num">{items.length}</span></div>
          {name === 'Upcoming' ? (
            // Upcoming stays in date order, so holding to reorder wouldn't stick there.
            <ul className="list">{items.map((t) => <li key={t.id} className="card"><TaskRow task={t} today={today} lists={list ? [] : s.lists} onOpen={() => nav.editTask(t)} /></li>)}</ul>
          ) : (
            <SortableList<Task> items={items} onMove={(t, order) => patch('tasks', { id: t.id, order })} onSwipe={toggleTask}
              render={(t) => <TaskRow task={t} today={today} lists={list ? [] : s.lists} showDay={name === 'Overdue'} onOpen={() => nav.editTask(t, items)} />} />
          )}
        </section>
      ))}
      {done.length > 0 && (
        <section className="section">
          <button className="btn slim" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>{showDone ? 'Hide done' : `Show done (${done.length})`}</button>
          {showDone && <ul className="list" style={{ marginTop: 12 }}>{done.slice(0, DONE_SHOWN).map((t) => <li key={t.id} className="card"><TaskRow task={t} today={today} lists={s.lists} onOpen={() => nav.editTask(t)} /></li>)}</ul>}
        </section>
      )}
      {nav.layer(sheet && <ListSheet list={sheet === 'new' ? undefined : sheet} onClose={() => setSheet(null)} />)}
    </div>
  )
}
