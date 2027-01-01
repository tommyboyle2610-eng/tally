import { Check, Moon, ShieldCheck } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { entryId, dayStatus, shareToday, streaks, type EntryMap } from './lib/habits'
import { hueOf, type Habit, type Theme } from './lib/types'
import { Shape } from './Scenes'
import { Buddy } from './ThemeArt'
import { Burst, spring } from './ui'

interface Props { habits: Habit[]; today: string; entries: EntryMap; burst: string; onTap: (h: Habit) => void }

function facts(h: Habit, today: string, entries: EntryMap) {
  const status = dayStatus(h, today, today, entries)
  const value = entries.get(entryId(h.id, today))?.value ?? 0
  const { current: run, best } = streaks(h, today, entries)
  const quit = h.type === 'quit'
  const mins = h.type === 'minutes'
  const clean = run === 1 ? 'day clean' : 'days clean'
  const done = status === 'done' && !quit
  const part = shareToday(h, today, entries)
  const hold = quit && part === 1
  const on = done || hold
  const rest = status === 'rest'
  const words = quit ? `${run} ${clean}` : rest ? 'rest day' : done ? 'done' : mins ? `${value} of ${h.target} minutes` : 'not done yet'
  return {
    clean, value, run, quit, mins, done, hold, on, rest, part,
    note: rest ? 'Rest day' : quit ? `${run} ${clean}` : mins ? `${value} of ${h.target} min` : run ? `${run} in a row` : best ? `Best ${best}` : 'New',
    caption: rest ? 'Rest day' : quit ? clean : mins ? `of ${h.target} min` : run ? `${run} in a row` : best ? `Best ${best}` : 'New',
    button: {
      type: 'button' as const, 'data-on': on, 'data-hold': hold || undefined, 'data-hue': hueOf(h), 'aria-pressed': h.type === 'check' ? done : undefined,
      'aria-label': `${h.name}, ${words}${quit ? '' : `, ${run} in a row`}`,
    },
  }
}

/** The tick on habit rows and blocks: an empty ring that fills when done. */
export const Mark = ({ done, rest, burst, hold }: { done: boolean; rest: boolean; burst: boolean; hold?: boolean }) => (
  <span className="mark" data-on={done || hold}>
    <AnimatePresence initial={false}>{hold ? <ShieldCheck size={20} strokeWidth={2.5} /> : done ? <motion.span initial={{ scale: 0.5 }} animate={{ scale: 1 }} transition={spring}><Check size={20} strokeWidth={3.5} /></motion.span> : rest && <Moon size={18} />}</AnimatePresence>
    <Burst show={burst} />
  </span>
)

function Rings({ habits, today, entries, burst, onTap }: Props) {
  const C = 2 * Math.PI * 29
  return (
    <div className="tiles" role="group" aria-label="Habits today">
      {habits.map((h) => {
        const f = facts(h, today, entries)
        return (
          <button key={h.id} className="tile" {...f.button} onClick={() => onTap(h)}>
            <span className="ring">
              <svg className="dial" viewBox="0 0 64 64" aria-hidden>
                <circle cx="32" cy="32" r="29" stroke="var(--edge)" style={{ strokeWidth: 3 }} strokeDasharray={f.rest ? '2 11' : undefined} />
                {f.part > 0 && <motion.circle cx="32" cy="32" r="29" stroke="var(--accent)" strokeDasharray={C} initial={false} animate={{ strokeDashoffset: C * (1 - f.part) }} transition={{ type: 'spring', stiffness: 160, damping: 20 }} />}
              </svg>
              <AnimatePresence initial={false}><motion.span key={String(f.done)} initial={{ scale: 0.5 }} animate={{ scale: 1 }} transition={spring} className="num" style={{ fontSize: 20, fontWeight: 800 }}>
                {f.done ? <Check size={28} strokeWidth={3.5} color="var(--accent)" /> : f.rest ? <Moon size={22} /> : f.mins ? `${f.value}m` : f.quit ? f.run : null}
              </motion.span></AnimatePresence>
              <Burst show={burst === h.id} />
            </span>
            <span><span className="name">{h.name}</span><span className="muted num" style={{ fontSize: 13 }}>{f.caption}</span></span>
          </button>
        )
      })}
    </div>
  )
}

/** Blocks that flood with the habit's color. Minutes habits get double width, because their fill level is worth reading. */
function Blocks({ habits, today, entries, burst, onTap }: Props) {
  // A lone single at the end would leave a hole, so it stretches instead.
  const singles = habits.filter((h) => h.type !== 'minutes')
  const stretch = singles.length % 2 ? singles[singles.length - 1].id : ''
  return (
    <div className="blocks" role="group" aria-label="Habits today">
      {habits.map((h) => {
        const f = facts(h, today, entries)
        return (
          <button key={h.id} className="block" data-long={h.name.length > 14} data-wide={f.mins || h.id === stretch} {...f.button} onClick={() => onTap(h)}>
            <motion.i className="flood" initial={false} animate={f.mins ? { scaleX: f.part, scaleY: 1 } : { scaleX: 1, scaleY: f.on ? 1 : 0 }} transition={{ type: 'spring', stiffness: 260, damping: 30 }} />
            <Shape hue={hueOf(h)} />
            <span className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <span className="name">{h.name}</span>{(!f.quit || f.hold) && <Mark done={f.done} hold={f.hold} rest={f.rest} burst={burst === h.id} />}
            </span>
            <span className="foot num"><b data-big={(f.mins ? f.value : f.run) > 99}>{f.mins ? f.value : f.run}</b> {f.mins || f.rest ? f.caption : f.quit ? f.clean : 'in a row'}</span>
          </button>
        )
      })}
    </div>
  )
}

/** Buddies: the character is the button, and its face is the status. */
function Crew({ habits, today, entries, burst, onTap }: Props) {
  return (
    <div className="crew" role="group" aria-label="Habits today">
      {habits.map((h) => {
        const f = facts(h, today, entries)
        return (
          <button key={h.id} className="pal" {...f.button} onClick={() => onTap(h)}>
            <span className="ring"><Buddy hue={hueOf(h)} mood={f.hold ? 'cool' : f.done ? 'happy' : f.part > 0 ? 'awake' : 'asleep'} /><Burst show={burst === h.id} /></span>
            <span className="name">{h.name}</span>
            <span className="small muted num">{f.note}</span>
          </button>
        )
      })}
    </div>
  )
}

/** Comic: panels of uneven width, like a page, with the streak as the lettering. */
function Panels({ habits, today, entries, burst, onTap }: Props) {
  return (
    <div className="panels" role="group" aria-label="Habits today">
      {habits.map((h, i) => {
        const f = facts(h, today, entries)
        return (
          <button key={h.id} className="panel" data-size={i === habits.length - 1 && i % 2 === 0 ? 'full' : i % 4 === 0 || i % 4 === 3 ? 'big' : 'small'} {...f.button} onClick={() => onTap(h)}>
            {f.mins && !f.done && <motion.i className="flood" initial={false} animate={{ scaleX: f.part }} transition={{ type: 'spring', stiffness: 260, damping: 30 }} />}
            <span className="name">{h.name}</span>
            <span className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
              <span className="foot num"><b>{f.mins ? f.value : f.run}</b><span>{f.mins || f.rest ? f.caption : f.quit ? f.clean : 'in a row'}</span></span>
              {(!f.quit || f.hold) && <Mark done={f.done} hold={f.hold} rest={f.rest} burst={burst === h.id} />}
            </span>
          </button>
        )
      })}
    </div>
  )
}

/** Blank: only the words. A finished habit is crossed out. */
function Words({ habits, today, entries, onTap }: Props) {
  return (
    <div className="words" role="group" aria-label="Habits today">
      {habits.map((h) => {
        const f = facts(h, today, entries)
        return <button key={h.id} className="word" {...f.button} onClick={() => onTap(h)}><span className="name">{h.name}</span><span className="num muted">{f.mins && !f.done ? `${f.value}/${h.target}` : f.rest ? 'rest' : f.run}</span></button>
      })}
    </div>
  )
}

export function HabitsToday({ theme, ...p }: Props & { theme: Theme }) {
  if (!p.habits.length) return null
  const Layout = { buddies: Crew, slate: Rings, bloc: Blocks, comic: Panels, blank: Words }[theme]
  return <Layout {...p} />
}
