import { Check } from 'lucide-react'
import { animate, AnimatePresence, motion, Reorder, useDragControls, useMotionValue, useMotionValueEvent, useTransform } from 'motion/react'
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { orderAt } from './lib/actions'
import { haptic } from './lib/device'
import { spring } from './ui'

interface Item { id: string; order: number }
const HOLD_MS = 380
/** Row travel, which trails the finger by the drag elasticity below. */
const SWIPE_PX = 68

/** Rows you can hold to reorder and, with `onSwipe`, swipe right to complete. */
export function SortableList<T extends Item>({ items, onMove, onSwipe, render }: {
  items: T[]
  onMove: (item: T, order: number) => void
  onSwipe?: (item: T) => void
  render: (item: T) => ReactNode
}) {
  const [ids, setIds] = useState<string[] | null>(null)
  const byId = new Map(items.map((i) => [i.id, i]))
  // While dragging, the local order wins; data that changes underneath still shows up.
  const shown = ids
    ? [...ids.filter((id) => byId.has(id)).map((id) => byId.get(id)!), ...items.filter((i) => !ids.includes(i.id))]
    : items
  const drop = (item: T) => {
    const index = shown.findIndex((i) => i.id === item.id)
    if (items[index]?.id !== item.id) onMove(item, orderAt(shown, index))
    setIds(null)
  }
  return (
    <Reorder.Group as="ul" className="list" axis="y" values={shown.map((i) => i.id)} onReorder={(v) => { haptic.tick(); setIds(v) }}>
      <AnimatePresence initial={false}>
      {shown.map((item) => (
        <Row key={item.id} id={item.id} onLift={() => setIds(shown.map((i) => i.id))} onDrop={() => drop(item)} onSwipe={onSwipe && (() => onSwipe(item))}>
          {render(item)}
        </Row>
      ))}
      </AnimatePresence>
    </Reorder.Group>
  )
}

function Row({ id, children, onLift, onDrop, onSwipe }: { id: string; children: ReactNode; onLift: () => void; onDrop: () => void; onSwipe?: () => void }) {
  const controls = useDragControls()
  const [lifted, setLifted] = useState(false)
  const liftedRef = useRef(false)
  const ref = useRef<HTMLLIElement>(null)
  const timer = useRef(0)
  const from = useRef({ x: 0, y: 0 })
  const moved = useRef(false)
  const x = useMotionValue(0)
  const reveal = useTransform(x, [0, 4, SWIPE_PX - 1, SWIPE_PX], [0, 0.35, 0.6, 1])
  const grow = useTransform(x, [0, SWIPE_PX], [0.6, 1.15])

  // A tick at the point of no return, so full color means letting go will complete it.
  const past = useRef(false)
  useMotionValueEvent(x, 'change', (v) => {
    if (v >= SWIPE_PX && !past.current) haptic.tick()
    past.current = v >= SWIPE_PX
  })

  const cancel = () => clearTimeout(timer.current)
  const settle = () => {
    cancel()
    if (!liftedRef.current) return
    liftedRef.current = false
    setLifted(false)
    onDrop()
  }
  useEffect(() => {
    const el = ref.current!
    // Once a row is lifted the finger moves the row, so the page must not scroll.
    const hold = (e: TouchEvent) => liftedRef.current && e.preventDefault()
    el.addEventListener('touchmove', hold, { passive: false })
    return () => {
      clearTimeout(timer.current)
      el.removeEventListener('touchmove', hold)
    }
  }, [])

  const down = (e: PointerEvent) => {
    if (e.button !== 0) return
    from.current = { x: e.clientX, y: e.clientY }
    moved.current = false
    const native = e.nativeEvent
    timer.current = window.setTimeout(() => {
      liftedRef.current = true
      moved.current = true
      setLifted(true)
      haptic.grab()
      onLift()
      controls.start(native)
    }, HOLD_MS)
  }
  const move = (e: PointerEvent) => {
    if (Math.hypot(e.clientX - from.current.x, e.clientY - from.current.y) > 8) {
      moved.current = true
      if (!liftedRef.current) cancel()
    }
  }
  return (
    <Reorder.Item
      ref={ref} value={id} as="li" className={`item ${lifted ? 'lifted' : ''}`} dragListener={false} dragControls={controls}
      onPointerDown={down} onPointerMove={move} onPointerUp={settle} onPointerCancel={settle}
      onContextMenu={(e) => e.preventDefault()}
      onClickCapture={(e) => { if (moved.current) { e.preventDefault(); e.stopPropagation(); moved.current = false } }}
      initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: lifted ? 1.03 : 1 }} exit={{ opacity: 0, transition: { delay: 0.16, duration: 0.14 } }} transition={spring}
    >
      {onSwipe && (
        <motion.div className="under" style={{ opacity: reveal }} aria-hidden>
          <motion.span style={{ scale: grow, display: 'grid' }}><Check strokeWidth={3.5} /></motion.span>
        </motion.div>
      )}
      <motion.div
        className="card" style={{ x }} drag={onSwipe && !lifted ? 'x' : false} dragDirectionLock
        dragConstraints={{ left: 0, right: 0 }} dragElastic={{ left: 0, right: 0.7 }}
        onDragEnd={(_, info) => {
          const far = x.get() > SWIPE_PX || (info.velocity.x > 600 && x.get() > 40)
          void animate(x, 0, spring)
          if (far) onSwipe?.()
        }}
      >
        {children}
      </motion.div>
    </Reorder.Item>
  )
}
