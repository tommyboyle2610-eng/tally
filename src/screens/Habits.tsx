import { Plus } from 'lucide-react'
import { useMemo } from 'react'
import { addDays, toDate } from '../lib/dates'
import { dayStatus, entryId, isPaused, shareToday, streaks } from '../lib/habits'
import { patch, settingsOf, useStore } from '../lib/store'
import { hueOf, type Habit } from '../lib/types'
import { scheduleLabel } from '../HabitSheet'
import { SortableList } from '../SortableList'
import { Emblem, FirstLook } from '../ThemeArt'
import { Tally } from '../ui'
import type { Nav } from '../App'

export function Habits({ today, nav }: { today: string; nav: Nav }) {
  const s = useStore()
  const { tone, theme } = settingsOf(s)
  const entries = useMemo(() => new Map(s.entries.map((e) => [e.id, e])), [s.entries])
  const habits = [...s.habits].sort((a, b) => a.order - b.order)
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6))
  return (
    <div className={`screen ${tone === 'strict' ? 'strict' : ''}`}>
      <header><h1>Habits</h1></header>
      {!habits.length && (
        <FirstLook theme={theme}>
          <div>Start with one small thing you can do most days.</div>
          <button className="btn slim primary" onClick={nav.addHabit}><Plus size={20} />Add a habit</button>
        </FirstLook>
      )}
      <SortableList<Habit> items={habits} onMove={(h, order) => patch('habits', { id: h.id, order })}
        render={(h) => {
          const run = streaks(h, today, entries)
          const quit = h.type === 'quit'
          const week = days.map((d) => {
            const e = entries.get(entryId(h.id, d))
            return { d, st: quit ? (e?.kind === 'slip' ? 'slip' : d < h.start ? 'off' : 'done') : dayStatus(h, d, today, entries) }
          })
          const many = (s: string) => week.filter((w) => w.st === s).length
          const missed = many('missed') + many('slip')
          return (
            <button className="habit stack" data-hue={hueOf(h)} onClick={() => nav.editHabit(h, habits)}>
              <div className="row" style={{ alignItems: 'flex-start' }}>
                <Emblem theme={theme} hue={hueOf(h)} quit={quit} part={shareToday(h, today, entries)} />
                <div className="grow">
                  <div className="habit-name">{h.name}</div>
                  <div className="small muted">{isPaused(h, today) ? 'Paused' : scheduleLabel(h)}</div>
                </div>
                <div className="num" style={{ textAlign: 'right' }}>
                  <div style={{ fontWeight: 800, fontSize: 18 }}>{run.current}</div>
                  <div className="small muted">{quit ? (run.current === 1 ? 'day clean' : 'days clean') : 'in a row'}</div>
                </div>
              </div>
              {run.current > 0 ? <Tally count={run.current} max={25} height={26} /> : tone === 'silent' ? null : tone === 'gentle' ? (run.best > 0 && <div className="small muted num">Best so far: {run.best}</div>) : <div className="small muted">{quit ? (run.best > 0 ? `Longest so far: ${run.best} ${run.best === 1 ? 'day' : 'days'}.` : 'Day one starts today.') : run.best > 0 ? `Best so far is ${run.best}. Go again today.` : 'First mark goes here.'}</div>}
              <div className="week" role="img" aria-label={`Last seven days: ${many('done')} ${quit ? 'clean' : 'done'}${missed ? `, ${missed} ${quit ? 'slipped' : 'missed'}` : ''}${many('pending') ? ', today still open' : ''}`}>
                {week.map(({ d, st }) => <span key={d}><i className="pipday" data-s={st} />{toDate(d).toLocaleDateString([], { weekday: 'narrow' })}</span>)}
              </div>
            </button>
          )
        }} />
    </div>
  )
}
