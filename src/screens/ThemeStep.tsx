import { Check, ChevronLeft, ChevronRight, Moon, Sun } from 'lucide-react'
import { motion } from 'motion/react'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { addDays } from '../lib/dates'
import { haptic, useNow } from '../lib/device'
import { emptyData, getState, SampleState } from '../lib/store'
import type { Entry, Habit, Settings, Task } from '../lib/types'
import { isDark, TabBar, type Nav } from '../App'
import { sheetSpring } from '../ui'
import { ACCENTS, accentFor, THEMES } from './Settings'
import { Today } from './Today'

const idle = () => {}
const noNav: Nav = { go: idle, settings: idle, addTask: idle, addHabit: idle, editTask: idle, editHabit: idle, layer: () => null }

/** A believable day, so each theme shows finished, partly done and open things. Never saved. */
function sampleDay(today: string) {
  const habit = (id: string, name: string, days: number, p: Partial<Habit> = {}): Habit => ({
    id, name, type: 'check', target: 20, schedule: { kind: 'daily' }, start: addDays(today, -days), remindAt: null, pauses: [], order: 0, ...p,
  })
  const habits = [
    habit('a', 'Stretch', 14, { hue: 0, order: 1, remindAt: '07:30' }), habit('b', 'Read', 6, { hue: 1, order: 2, type: 'minutes', remindAt: '21:00' }),
    habit('c', 'Gym', 8, { hue: 2, order: 3 }), habit('d', 'No smoking', 23, { hue: 3, order: 4, type: 'quit' }), habit('e', 'Water plants', 31, { hue: 4, order: 5 }),
  ]
  const entries: Entry[] = habits.filter((h) => h.type !== 'quit').flatMap((h) => {
    const days: Entry[] = []
    for (let d = h.start; d < today; d = addDays(d, 1)) days.push({ id: `${h.id}_${d}`, habitId: h.id, date: d, value: 20, kind: 'log' })
    return days
  })
  const log = (id: string, value: number) => entries.push({ id: `${id}_${today}`, habitId: id, date: today, value, kind: 'log' })
  log('a', 1)
  log('b', 12)
  const task = (id: string, title: string, p: Partial<Task> = {}): Task => ({
    id, title, due: today, time: null, priority: 0, notes: '', subtasks: [], repeat: 'none', listId: null, remind: false, done: false, doneAt: null, nextId: null, monthDay: null, order: 0, ...p,
  })
  const tasks = [task('t', 'Pay rent', { priority: 3, listId: 'l', order: 1 }), task('u', 'Put the bins out', { time: '23:30', remind: true, order: 2 }), task('v', 'Buy milk', { done: true, doneAt: Date.now() })]
  return { ...emptyData(), habits, entries, tasks, lists: [{ id: 'l', name: 'Home', color: '#4fb3e8', order: 1 }] }
}

/** A phone with the same screen shape as this one, scaled to fit. Its screen lays out at full size, so nothing inside is simplified. */
function usePhone() {
  const box = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState({ w: 360, h: 740, scale: 0 })
  useLayoutEffect(() => {
    const measure = () => {
      const w = Math.min(innerWidth, 430)
      const h = Math.min(Math.max(innerHeight, w * 1.9), w * 2.2)
      const { clientWidth, clientHeight } = box.current!
      setFit({ w, h, scale: Math.min((clientHeight - 36) / h, (clientWidth - 48) / w) })
    }
    const watch = new ResizeObserver(measure)
    watch.observe(box.current!)
    measure()
    return () => watch.disconnect()
  }, [])
  return { box, ...fit }
}

/** Setup's theme step: the real Today screen in each theme, inside a phone. */
export function ThemeStep({ value, onChange, onNext, onBack }: { value: Settings; onChange: (p: Partial<Settings>) => void; onNext: () => void; onBack: () => void }) {
  const { now, today } = useNow()
  const sample = useMemo(() => sampleDay(today), [today])
  const state = useMemo(() => ({ ...getState(), ...sample, meta: [value] }), [sample, value])
  const phone = usePhone()
  const way = useRef(1)
  const at = THEMES.findIndex(([id]) => id === value.theme)
  const [, name, about] = THEMES[at]
  const dark = isDark(value.mode)
  const turn = (by: 1 | -1) => {
    way.current = by
    haptic.tick()
    const [theme] = THEMES[(at + by + THEMES.length) % THEMES.length]
    onChange({ theme, accent: accentFor(theme, value) })
  }
  return (
    <div className="try">
      <motion.div className="try-view" ref={phone.box} onPanEnd={(_, { offset }) => { if (Math.abs(offset.x) > 50 && Math.abs(offset.x) > Math.abs(offset.y)) turn(offset.x < 0 ? 1 : -1) }}>
        <div className="phone" style={{ width: phone.w * phone.scale, height: phone.h * phone.scale }}>
        <div className="phone-body" style={{ width: phone.w, height: phone.h, transform: `scale(${phone.scale})` }}>
        <motion.div className="try-page" key={value.theme} initial={{ x: way.current * 70, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={sheetSpring}>
          <div className="try-scroll"><div inert><SampleState value={state}><Today now={now} today={today} nav={noNav} /></SampleState></div></div>
          <div inert><TabBar tab="today" onTab={idle} onAdd={idle} /></div>
        </motion.div>
        </div>
        </div>
      </motion.div>
      <div className="try-panel">
        <div className="row">
          <button className="icon-btn" aria-label="Previous theme" onClick={() => turn(-1)}><ChevronLeft /></button>
          <div className="grow" aria-live="polite" style={{ textAlign: 'center' }}><h2>{name}</h2><div className="small muted">{about}. <span className="num">{at + 1} of {THEMES.length}</span></div></div>
          <button className="icon-btn" aria-label="Next theme" onClick={() => turn(1)}><ChevronRight /></button>
        </div>
        <div className="row try-tune">
          {/* Blank is one-color by design. */}
          {value.theme !== 'blank' && ACCENTS.map(([id, label, onDark, onLight]) => (
            <button key={id} className="swatch" aria-label={`${label} accent`} aria-pressed={id === value.accent} style={{ background: dark ? onDark : onLight }} onClick={() => { haptic.tick(); onChange({ accent: id }) }}>{id === value.accent && <Check size={20} strokeWidth={3.5} />}</button>
          ))}
          <button className="icon-btn" aria-label={dark ? 'Switch to light' : 'Switch to dark'} onClick={() => { haptic.tick(); onChange({ mode: dark ? 'light' : 'dark' }) }}>{dark ? <Sun size={22} /> : <Moon size={22} />}</button>
        </div>
        <div className="row"><button className="btn" onClick={onBack}>Back</button><button className="btn primary grow" onClick={onNext}>Use {name}</button></div>
      </div>
    </div>
  )
}
