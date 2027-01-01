import { Pencil } from 'lucide-react'
import { animate, AnimatePresence, motion, useMotionValue, useTransform } from 'motion/react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { haptic, useBack } from '../lib/device'
import { put } from '../lib/store'
import { defaultSettings, type Habit, type Settings, type Task, type Tone } from '../lib/types'
import { applyLook } from '../App'
import { blankHabit, habitError, HabitFields, scheduleLabel, tidyHabit } from '../HabitSheet'
import { Mark } from '../HabitTiles'
import { TaskRow } from '../TaskRow'
import { Emblem } from '../ThemeArt'
import { sheetSpring, spring } from '../ui'
import { ThemeStep } from './ThemeStep'

const STROKES = ['M14 10V90', 'M38 8V92', 'M62 10V90', 'M86 7V91', 'M-2 76L102 24']

/** Progress through setup, kept the way the app keeps everything: four strokes and a slash. */
export const Marks = ({ n }: { n: number }) => (
  <svg className="marks" viewBox="-8 0 116 100" role="img" aria-label={`Step ${n} of 5`}>
    {STROKES.map((d, i) => <g key={d}><path d={d} stroke="var(--line)" />{i < n && <motion.path d={d} stroke="var(--accent)" initial={i === n - 1 ? { pathLength: 0 } : false} animate={{ pathLength: 1 }} transition={{ duration: 0.3, delay: 0.1 }} />}</g>)}
  </svg>
)

/** Four strokes draw themselves and the fifth is yours: drag across them, or press the button. */
function Welcome({ onDone, onSkip }: { onDone: () => void; onSkip: () => void }) {
  const drawn = useMotionValue(0)
  const shown = useTransform(drawn, (v) => (v > 0.01 ? 1 : 0))
  const [made, setMade] = useState(false)
  const leave = useRef(0)
  useEffect(() => () => clearTimeout(leave.current), [])
  const make = () => {
    if (made) return
    setMade(true)
    void animate(drawn, 1, { duration: 0.22, ease: 'easeOut' })
    haptic.cheer()
    leave.current = window.setTimeout(onDone, 1000)
  }
  return (
    <motion.div className="welcome" data-made={made} exit={{ opacity: 0, transition: { duration: 0.15 } }}
      onPan={(_, { offset }) => { if (!made) drawn.set(Math.min(1, Math.max(0, Math.abs(offset.x) / 230))) }}
      onPanEnd={() => { if (drawn.get() > 0.45) make(); else void animate(drawn, 0, { duration: 0.2 }) }}>
      {made && <motion.i className="wash" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ duration: 0.45, delay: 0.12, ease: [0.3, 0, 0.2, 1] }} />}
      <button className="btn slim skip" onClick={onSkip}>Skip setup</button>
      <motion.svg viewBox="-8 0 116 100" aria-hidden animate={made ? { scale: [1, 1.1, 1], rotate: [0, -3, 0] } : {}} transition={{ duration: 0.45, delay: 0.1 }}>
        {STROKES.slice(0, 4).map((d, i) => <motion.path key={d} d={d} className="stroke" initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }} transition={{ delay: 0.25 + i * 0.16, duration: 0.2, ease: 'easeOut', opacity: { delay: 0.25 + i * 0.16, duration: 0.01 } }} />)}
        {/* Shows the gesture until you make it. */}
        {!made && <motion.path d={STROKES[4]} stroke="var(--line)" initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: [0, 1, 1], opacity: [0, 1, 0] }} transition={{ duration: 1.5, delay: 1.6, repeat: Infinity, repeatDelay: 1.1 }} />}
        <motion.path d={STROKES[4]} className="slash" style={{ pathLength: drawn, opacity: shown }} />
      </motion.svg>
      <motion.div className="stack" initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ ...sheetSpring, delay: 0.95 }}>
        <h1>{made ? 'That’s one.' : 'Small marks add up.'}</h1>
        <p className="muted">{made ? 'Now make Tally yours.' : 'Your to-dos and habits in one place. Draw the fifth mark to begin.'}</p>
        <button className="btn primary wide" onClick={make}>Make your mark</button>
      </motion.div>
    </motion.div>
  )
}

const TONES: [Tone, string, string, string][] = [
  ['gentle', 'Gentle', 'A small burst, then on with your day.', 'Missed days stay quiet.'],
  ['motivating', 'Motivating', '5 in a row on Gym', 'Best so far is 12. Go again today.'],
  ['strict', 'Strict', 'A small burst. No fuss.', 'Misses are crossed in red, and overdue tasks are counted.'],
  ['silent', 'Silent', 'Just the tick.', 'Nothing is said.'],
]
const WEEK = ['done', 'done', 'missed', 'done', 'missed', 'done', 'pending']
function ToneDemo({ tone }: { tone: Tone }) {
  const [done, setDone] = useState(false)
  const [burst, setBurst] = useState(false)
  useEffect(() => {
    setDone(false)
    setBurst(false)
    const t = [setTimeout(() => { setDone(true); setBurst(tone !== 'silent') }, 450), setTimeout(() => setBurst(false), 1250)]
    return () => t.forEach(clearTimeout)
  }, [tone])
  const [, , finish, miss] = TONES.find(([id]) => id === tone)!
  return (
    <div className={`stage ${tone === 'strict' ? 'strict' : ''}`} data-hue={2} aria-live="polite">
      <div className="row"><div className="grow"><div className="small muted">When you finish</div><div className="say">Gym</div></div><Mark done={done} rest={false} burst={burst} /></div>
      <motion.div key={tone} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: 0.5 }} className={tone === 'motivating' ? 'cheer' : ''}>{finish}</motion.div>
      <hr />
      <div className="small muted">When you miss a day</div>
      <div className="week" aria-hidden>{WEEK.map((s, i) => <span key={i}><i className="pipday" data-s={s} /></span>)}</div>
      <motion.div key={`${tone}2`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }} className={tone === 'strict' ? 'late' : ''}>{miss}</motion.div>
    </div>
  )
}

const DETAILS: [Settings['taskDetail'], string, string[]][] = [
  ['bare', 'Bare', ['Name', 'Day']], ['medium', 'Medium', ['Time', 'Priority', 'Notes']], ['full', 'Full', ['Subtasks', 'Repeats']],
]
function DetailDemo({ detail, today }: { detail: Settings['taskDetail']; today: string }) {
  const level = DETAILS.findIndex(([id]) => id === detail)
  const task: Task = {
    id: 'demo', title: 'Pack for the trip', due: today, time: level ? '18:00' : null, priority: level ? 3 : 0, notes: '', repeat: level > 1 ? 'weekly' : 'none',
    subtasks: level > 1 ? ['Charger', 'Passport', 'Snacks'].map((text, i) => ({ id: text, text, done: !i })) : [], listId: null, remind: level > 0, done: false, doneAt: null, nextId: null, monthDay: null, order: 0,
  }
  return (
    <div className="stage">
      <div className="small muted">Your tasks look like this</div>
      <div inert className="demo-task"><TaskRow task={task} today={today} lists={[]} onOpen={() => {}} /></div>
      <hr />
      <div className="small muted">The form asks for</div>
      <div className="chips"><AnimatePresence mode="popLayout">{DETAILS.slice(0, level + 1).flatMap(([, , f]) => f).map((f, i) => <motion.span layout key={f} className="bit" initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.5, opacity: 0, transition: { duration: 0.1 } }} transition={{ ...spring, delay: i * 0.03 }}>{f}</motion.span>)}</AnimatePresence></div>
    </div>
  )
}

const IDEAS: [string, Partial<Habit>][] = [
  ['Stretch', {}], ['Read', { type: 'minutes', target: 20 }], ['Walk outside', {}], ['Drink water', {}], ['Journal', { type: 'minutes', target: 5 }], ['No smoking', { type: 'quit' }],
]

const Pick = <T extends string>({ label, options, value, onChange }: { label: string; options: (readonly [T, string])[]; value: T; onChange: (v: T) => void }) => (
  <div className="picks" role="radiogroup" aria-label={label} style={{ gridTemplateColumns: `repeat(${options.length === 4 ? 2 : options.length}, minmax(0, 1fr))` }}>
    {options.map(([id, name]) => <button key={id} className="choice" role="radio" aria-checked={id === value} onClick={() => { haptic.tick(); onChange(id) }}>{name}</button>)}
  </div>
)

const TITLES = ['', '', 'How should Tally talk to you?', 'How much do tasks need?', 'Pick your first habit']

/** Five steps, one tally. Every choice plays out on screen, and nothing is saved until the end. */
export function Setup({ today }: { today: string }) {
  const [step, setStep] = useState(0)
  const [s, setS] = useState<Settings>(defaultSettings)
  const [idea, setIdea] = useState<number | null>(null)
  const [own, setOwn] = useState<Habit>(() => blankHabit(today))
  const [error, setError] = useState('')
  const [leaving, setLeaving] = useState(false)
  const way = useRef(1)
  // Before paint, so a theme never flashes in the last one's colors.
  useLayoutEffect(() => applyLook(s), [s.theme, s.mode, s.accent])
  useBack(() => go(step - 1), step > 0 && !leaving)
  const change = (p: Partial<Settings>) => setS((x) => ({ ...x, ...p }))
  const go = (to: number) => { way.current = to > step ? 1 : -1; haptic.tick(); setStep(to) }
  const writing = idea === IDEAS.length
  const made = (i: number): Habit => ({ ...own, ...IDEAS[i][1], name: IDEAS[i][0], hue: i % 5 })
  const chosen = idea === null ? null : writing ? own : made(idea)

  const finish = (habit: Habit | null) => {
    if (leaving) return
    if (habit) {
      const problem = habitError(habit)
      if (problem) return setError(problem)
    }
    haptic.cheer()
    setLeaving(true)
    // The color wipe covers the screen first, so the app appears from behind it.
    setTimeout(() => {
      if (habit) put('habits', tidyHabit(habit, today))
      put('meta', s)
    }, 520)
  }
  return (
    <>
      <AnimatePresence mode="popLayout" initial={false}>
        {step === 0 && <Welcome key="0" onDone={() => go(1)} onSkip={() => finish(null)} />}
        {step === 1 && (
          <motion.div key="1" initial={{ y: way.current * 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.12 } }} transition={sheetSpring}>
            <ThemeStep value={s} onChange={change} onBack={() => go(0)} onNext={() => go(2)} />
          </motion.div>
        )}
        {step > 1 && (
          <motion.div key={step} className="setup" initial={{ x: way.current * 60, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: way.current * -60, opacity: 0, transition: { duration: 0.12 } }} transition={sheetSpring}>
            <Marks n={step + 1} />
            <main>
              <h1>{TITLES[step]}</h1>
              {step === 2 && <><ToneDemo tone={s.tone} /><Pick label="Tone" value={s.tone} onChange={(tone) => change({ tone })} options={TONES.map(([id, name]) => [id, name] as const)} /></>}
              {step === 3 && <><DetailDemo detail={s.taskDetail} today={today} /><Pick label="Task detail" value={s.taskDetail} onChange={(taskDetail) => change({ taskDetail })} options={DETAILS.map(([id, name]) => [id, name] as const)} /></>}
              {step === 4 && (
                <>
                  <p className="muted">Something small that you can do most days.</p>
                  <div className="ideas" role="radiogroup" aria-label="First habit">
                    {IDEAS.map(([name], i) => {
                      const h = made(i)
                      return (
                        <button key={name} className="choice idea" role="radio" aria-checked={idea === i} data-hue={h.hue} onClick={() => { haptic.tick(); setIdea(idea === i ? null : i); setError('') }}>
                          <Emblem theme={s.theme} hue={h.hue!} part={idea === i ? 1 : 0} quit={false} />
                          <span><span className="habit-name">{name}</span><span className="small muted">{scheduleLabel(h)}</span></span>
                        </button>
                      )
                    })}
                    <button className="choice idea own" role="radio" aria-checked={writing} onClick={() => { haptic.tick(); setIdea(writing ? null : IDEAS.length); setError('') }}><Pencil size={20} /><span className="habit-name">Write your own</span></button>
                  </div>
                  {writing && <HabitFields h={own} set={(p) => { setOwn({ ...own, ...p }); setError('') }} error={error} />}
                </>
              )}
            </main>
            <div className="row setup-foot">
              <button className="btn" onClick={() => go(step - 1)}>Back</button>
              {step < 4 ? <button className="btn primary grow" onClick={() => go(step + 1)}>Next</button>
                : <button className="btn primary grow" onClick={() => finish(chosen)}>{chosen ? (writing ? 'Add habit and start' : `Start with ${chosen.name}`) : 'Start without a habit'}</button>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {leaving && <div className="wipe" aria-hidden>{['var(--accent)', 'var(--bg)'].map((background, i) => <motion.i key={background} style={{ background }} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ duration: 0.36, delay: i * 0.17, ease: [0.3, 0, 0.2, 1] }} />)}</div>}
    </>
  )
}
