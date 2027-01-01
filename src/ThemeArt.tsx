import { motion } from 'motion/react'
import type { ReactNode } from 'react'
import type { Theme } from './lib/types'
import { Mosaic, Shape } from './Scenes'

const slow = { type: 'spring', stiffness: 90, damping: 18 } as const

/** One unit of a streak, drawn in a 16 by 16 box. Themes without an entry use tally marks. */
export const GLYPHS: Partial<Record<Theme, (i: number) => ReactNode>> = {
  comic: () => <path d="M10 0 2 9h4l-2 7 10-10H9z" />,
  buddies: () => <>{[0, 1, 2, 3, 4].map((n) => <circle key={n} cx={8 + 4.4 * Math.sin((n * 2 * Math.PI) / 5)} cy={8 - 4.4 * Math.cos((n * 2 * Math.PI) / 5)} r="3.4" />)}<circle cx="8" cy="8" r="2.4" fill="var(--surface)" /></>,
}

const BODIES = [
  'M50 8C76 8 90 30 90 56S74 94 50 94 10 82 10 56 24 8 50 8Z',
  'M22 16H78C88 16 92 24 92 34V80C92 90 86 94 76 94H24C14 94 8 90 8 80V34C8 24 12 16 22 16Z',
  'M50 6C58 6 62 14 68 24L92 76C97 88 90 94 78 94H22C10 94 3 88 8 76L32 24C38 14 42 6 50 6Z',
  'M30 14C38 2 62 2 70 14C88 12 98 30 90 44C100 60 92 80 76 82C70 96 30 96 24 82C8 80 0 60 10 44C2 30 12 12 30 14Z',
  'M14 50C14 22 30 10 50 10S86 22 86 50V90L74 82 62 92 50 82 38 92 26 82 14 90Z',
]
/** A habit as a character: asleep until you start, awake part way, delighted when done. */
export function Buddy({ hue, mood }: { hue: number; mood: 'asleep' | 'awake' | 'happy' | 'cool' }) {
  const ink = { stroke: '#1b1b2b', strokeWidth: 4.5, strokeLinecap: 'round', fill: 'none' } as const
  const up = mood === 'happy' || mood === 'cool'
  return (
    <motion.svg className="buddy" viewBox="-12 -8 124 108" aria-hidden initial={false} style={{ originY: 1 }}
      animate={mood === 'happy' ? { scaleY: [0.8, 1.12, 1], rotate: [0, -6, 5, 0] } : { scaleY: mood === 'asleep' ? 0.93 : 1, rotate: 0 }} transition={{ duration: 0.5 }}>
      <path d={up ? 'M12 54Q-6 44-6 26M88 54Q106 44 106 26' : 'M12 58Q-4 66-4 80M88 58Q104 66 104 80'} {...ink} strokeWidth={9} stroke="var(--pop)" />
      <path d={BODIES[hue]} fill="var(--pop)" />
      <ellipse cx="27" cy="64" rx="7" ry="4.5" fill="#fff" opacity="0.45" /><ellipse cx="73" cy="64" rx="7" ry="4.5" fill="#fff" opacity="0.45" />
      {mood === 'asleep' && <path d="M29 53Q36 59 43 53M57 53Q64 59 71 53M46 69H54" {...ink} />}
      {mood === 'awake' && <><circle cx="36" cy="51" r="5.5" fill="#1b1b2b" /><circle cx="64" cy="51" r="5.5" fill="#1b1b2b" /><path d="M44 67Q50 71 56 67" {...ink} /></>}
      {mood === 'happy' && <><path d="M29 54Q36 44 43 54M57 54Q64 44 71 54" {...ink} /><path d="M38 64H62Q60 80 50 80T38 64Z" fill="#1b1b2b" /></>}
      {mood === 'cool' && <><path d="M22 45H78V50Q76 62 64 62 54 62 52 51H48Q46 62 36 62 24 62 22 50Z" fill="#1b1b2b" /><path d="M42 71Q52 76 59 69" {...ink} /></>}
      {mood === 'asleep' && <text x="86" y="18" fontSize="20" fontWeight="700" fill="var(--muted)">z</text>}
    </motion.svg>
  )
}

/** The habit's picture on Habits and Progress, in the themes that draw one. */
export function Emblem({ theme, hue, part, quit }: { theme: Theme; hue: number; part: number; quit: boolean }) {
  const art = theme === 'bloc' ? <Shape hue={hue} />
    : theme === 'buddies' ? <Buddy hue={hue} mood={part < 1 ? (part > 0 ? 'awake' : 'asleep') : quit ? 'cool' : 'happy'} /> : null
  return art && <span className="emblem">{art}</span>
}

/** What a screen shows before there is anything on it. */
export const FirstLook = ({ theme, children }: { theme: Theme; children: ReactNode }) => (
  <div className="empty first"><Emblem theme={theme} hue={0} part={0} quit={false} />{children}</div>
)

/** The piece each bold theme opens Today with. All of them show how much of the day is finished. */
export function Hero({ theme, finished, total, finale }: { theme: Theme; finished: number; total: number; finale?: boolean }) {
  const part = total ? finished / total : 0
  const left = total - finished
  const status = !total ? 'Nothing planned' : left ? `${left} to go` : 'All done'
  const say = `${finished} of ${total} done`
  if (theme === 'bloc') return <div className="hero" role="img" aria-label={say} data-finale={finale}><Mosaic finished={finished} total={total} /></div>
  if (theme === 'comic')
    return <div className="hero bubble">{!total ? 'A quiet day... too quiet.' : !left ? 'Kapow! Day saved!' : finished ? `${finished} down, ${left} to go!` : `${left} to go! Let's move!`}</div>
  if (theme === 'buddies')
    return (
      <div className="hero scene" role="img" aria-label={status}>
        <svg viewBox="0 0 320 130" preserveAspectRatio="xMidYMax slice" aria-hidden>
          <rect width="320" height="130" fill="var(--sky)" />
          <g fill="#fff" opacity="0.75"><rect x="30" y="30" width="62" height="18" rx="9" /><rect x="46" y="20" width="30" height="24" rx="12" /><rect x="238" y="46" width="52" height="16" rx="8" /><rect x="250" y="38" width="24" height="20" rx="10" /></g>
          <motion.g initial={false} animate={{ y: 62 - part * 58 }} transition={slow}>
            <circle cx="160" cy="58" r="44" fill="#ffe08a" opacity="0.5" /><circle cx="160" cy="58" r="34" fill="#ffc83d" />
            <g stroke="#5b3b00" strokeWidth="3.5" strokeLinecap="round" fill="none">{part === 1 ? <path d="M143 55Q149 48 155 55M165 55Q171 48 177 55M148 65Q160 79 172 65" /> : <path d="M149 52V56M171 52V56M152 67Q160 73 168 67" />}</g>
          </motion.g>
          <path d="M0 102Q80 66 170 100T320 84V130H0Z" fill="#6fc07f" /><path d="M0 116Q110 92 210 116T320 108V130H0Z" fill="#4da565" />
        </svg>
        <span className="sign num">{status}</span>
      </div>
    )
  if (theme === 'blank') return <div className="hero big"><b className="num">{left}</b><span>{total ? (left ? 'left today' : 'left. All done.') : 'planned today'}</span></div>
  return null
}

/** What pops out when a habit is finished. `null` falls back to the burst of strokes. */
export const SHOUTS: Partial<Record<Theme, string>> = { comic: 'POW!', buddies: 'Yay!' }
