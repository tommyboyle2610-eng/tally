import { Check, X } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createStore } from './lib/mini'
import type { Theme } from './lib/types'
import { GLYPHS, SHOUTS } from './ThemeArt'
import { haptic, useBack, wide } from './lib/device'

/** The theme on screen, which during setup is not saved yet. */
export const themeNow = createStore<Theme>('buddies')

export const spring = { type: 'spring', stiffness: 520, damping: 26, mass: 0.9 } as const
export const sheetSpring = { type: 'spring', stiffness: 420, damping: 32 } as const

/** A bottom sheet on the native dialog, which traps focus and hides the page behind it from screen readers. */
export function Sheet({ title, onClose, children, foot, dirty }: { title: string; onClose: () => void; dirty?: boolean; children: ReactNode; foot?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  // Slides up from the bottom edge on phones; appears in place on wide screens.
  const away = wide() ? { y: 16, opacity: 0 } : { y: '100%', opacity: 1 }
  useBack(onClose)
  useEffect(() => {
    const d = ref.current!
    // A message from the page would sit on this sheet's buttons, and its Undo would catch the tap.
    toasts.set(null)
    const back = document.activeElement as HTMLElement | null
    if (!d.open) d.showModal()
    // showModal focuses the close button; a form should start in its first field without scrolling the page.
    ;(d.querySelector<HTMLElement>('[data-first]') ?? d.querySelector<HTMLElement>('.sheet'))!.focus({ preventScroll: true })
    return () => {
      d.close()
      back?.focus({ preventScroll: true })
    }
  }, [])
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose() }}>
      <motion.div className="scrim" onClick={() => dirty || onClose()} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }} />
      <motion.div className="sheet" tabIndex={-1} initial={away} animate={{ y: 0, opacity: 1 }} exit={{ ...away, transition: { duration: 0.2, ease: [0.32, 0.72, 0, 1] } }} transition={sheetSpring}>
        <div className="sheet-head">
          <h2 id={id}>{title}</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><X /></button>
        </div>
        <div className="sheet-body">{children}</div>
        {foot && <div className="sheet-foot">{foot}</div>}
      </motion.div>
      {/* The page behind a dialog is hidden, so its toasts have to live inside it. */}
      <Toasts />
    </dialog>
  )
}

type Toast = { id: number; text: string; undo?: () => void }
const toasts = createStore<Toast | null>(null)
let toastTimer = 0
export function toast(text: string, undo?: () => void) {
  clearTimeout(toastTimer)
  toasts.set({ id: Date.now(), text, undo })
  toastTimer = window.setTimeout(() => toasts.set(null), undo ? 8000 : 3000)
}
export function Toasts() {
  const t = toasts.use()
  return (
    <div aria-live="polite">
      <AnimatePresence mode="popLayout">
        {t && (
          <motion.div key={t.id} className="toast" initial={{ y: 40, opacity: 0, scale: 0.92 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.12 } }} transition={spring}>
            <span style={{ overflowWrap: 'anywhere', minWidth: 0 }}>{t.text}</span>
            {t.undo && <button onClick={() => { haptic.tick(); t.undo!(); toasts.set(null) }}>Undo</button>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export function CheckBox({ on, label, priority = 0, onClick }: { on: boolean; label: string; priority?: number; onClick: () => void }) {
  return (
    <button type="button" className="check" role="checkbox" aria-checked={on} aria-label={label} onClick={onClick}>
      <motion.span className="box" data-p={on ? 0 : priority} initial={false} animate={{ scale: on ? [1, 1.28, 1] : 1 }} transition={{ duration: 0.3 }}>
        {on && <motion.span style={{ display: 'grid' }} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={spring}><Check size={20} strokeWidth={3.5} /></motion.span>}
      </motion.span>
    </button>
  )
}

export const Toggle = ({ on, label, onChange }: { on: boolean; label: string; onChange: (on: boolean) => void }) => (
  <button type="button" className="toggle" role="switch" aria-checked={on} aria-label={label} onClick={() => { haptic.tick(); onChange(!on) }}><i /></button>
)

export function Chips<T extends string | number | null>({ label, options, value, onChange }: { label: string; options: [T, ReactNode][]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="field">
      <span className="label" id={`c-${label}`}>{label}</span>
      <div className="chips" role="group" aria-labelledby={`c-${label}`}>
        {options.map(([v, text]) => (
          <button type="button" key={String(v)} className="chip" aria-pressed={v === value} onClick={() => { haptic.tick(); onChange(v) }}>{text}</button>
        ))}
      </div>
    </div>
  )
}

export function Choices<T extends string>({ label, options, value, onChange }: { label: string; options: [T, string, string][]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="stack" role="radiogroup" aria-label={label}>
      {options.map(([v, name, about]) => (
        <button type="button" key={v} className="choice" role="radio" aria-checked={v === value} onClick={() => { haptic.tick(); onChange(v) }}>
          <div style={{ fontWeight: 800 }}>{name}</div>
          <div className="small muted">{about}</div>
        </button>
      ))}
    </div>
  )
}

/** A streak as tally marks: four strokes and a slash per five. Only the newest stroke draws itself in. */
export function Tally({ count, max = 25, height = 30 }: { count: number; max?: number; height?: number }) {
  const theme = themeNow.use()
  const glyph = GLYPHS[theme]
  if (theme === 'blank') return null
  // Long streaks stop at the cap; the number beside them carries the total.
  const shown = Math.min(count, max)
  const groups = Math.ceil(shown / 5)
  const width = Math.max(1, groups) * 46 - 8
  const marks = Array.from({ length: shown }, (_, i) => {
    const x = Math.floor(i / 5) * 46 + 4
    const n = i % 5
    return n < 4 ? `M${x + n * 9} 4 V28` : `M${x - 4} 24 L${x + 32} 8`
  })
  if (glyph) {
    // At most ten, or five in a tight row; the number beside them carries the total.
    const most = max > 20 ? 10 : 5
    const few = Math.min(count, most)
    return (
      <svg className="tally glyphs" viewBox={`0 0 ${few * 19} 16`} height={height * 0.72} width={(few * 19 * height * 0.72) / 16} aria-hidden>
        <AnimatePresence initial={false}>{Array.from({ length: few }, (_, i) => (
          <g key={i} transform={`translate(${i * 19} 0)`}><motion.g initial={i === few - 1 ? { scale: 0 } : false} animate={{ scale: count > most && i === few - 1 ? 1.3 : 1 }} transition={spring}>{glyph(i)}</motion.g></g>
        ))}</AnimatePresence>
      </svg>
    )
  }
  return (
    <svg className="tally" viewBox={`0 0 ${width} 32`} height={height} width={(width * height) / 32} aria-hidden>
      <AnimatePresence initial={false}>{marks.map((d, i) => (
        <motion.path key={i} d={d} initial={i === shown - 1 ? { pathLength: 0 } : false} animate={{ pathLength: 1 }} transition={{ duration: 0.28, ease: 'easeOut' }} />
      ))}</AnimatePresence>
    </svg>
  )
}

/** A single short burst of strokes. */
export function Burst({ show }: { show: boolean }) {
  const still = useReducedMotion()
  const shout = SHOUTS[themeNow.use()]
  return (
    <AnimatePresence>
      {show && !still && shout && (
        <span className="party"><motion.b className="shout" initial={{ scale: 0.2, rotate: -20, opacity: 1 }} animate={{ scale: 1.15, rotate: -8, y: -14 }} exit={{ opacity: 0, scale: 1.3, transition: { duration: 0.15 } }} transition={spring}>{shout}</motion.b></span>
      )}
      {show && !still && !shout && (
        <span className="party">
          {Array.from({ length: 8 }, (_, i) => {
            const a = (i / 8) * Math.PI * 2
            return (
              <motion.i key={i} style={{ rotate: `${(a * 180) / Math.PI + 90}deg` }} initial={{ x: Math.cos(a) * 22, y: Math.sin(a) * 22, scaleY: 0.3, opacity: 1 }} animate={{ x: Math.cos(a) * 46, y: Math.sin(a) * 46, scaleY: 1, opacity: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.45, ease: 'easeOut' }} />
            )
          })}
        </span>
      )}
    </AnimatePresence>
  )
}
