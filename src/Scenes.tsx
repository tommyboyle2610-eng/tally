import type { CSSProperties } from 'react'

interface Day { finished: number; total: number }

/** How many of `n` marks to light. Rounds down, so a row never looks full before the day is. */
export const lit = ({ finished, total }: Day, n: number) => (total ? Math.floor((finished / total) * n + 1e-6) : 0)
const nth = (i: number) => ({ '--i': i }) as CSSProperties

/** Bloc's five habit shapes. They inherit their color, so they can sit on any block. */
export function Shape({ hue }: { hue: number }) {
  return (
    <svg className="shape" viewBox="0 0 100 100" fill="currentColor" aria-hidden>
      {hue === 0 && <circle cx="50" cy="50" r="50" />}
      {hue === 1 && <path d="M0 100A100 100 0 0 1 100 0V100Z" />}
      {hue === 2 && <path d="M0 100L50 0 100 100Z" />}
      {hue === 3 && <path d="M0 50A50 50 0 0 1 100 50ZM0 100A50 50 0 0 1 100 100Z" />}
      {hue === 4 && <path d="M0 0H20V100H0ZM40 0H60V100H40ZM80 0H100V100H80Z" />}
    </svg>
  )
}

/** Two rows of a fixed height, however many things the day holds. */
export function Mosaic(day: Day) {
  const n = Math.min(Math.max(day.total, 4), 16)
  const on = lit(day, n)
  return (
    <div className="mosaic" data-full={on === n} style={{ gridTemplateColumns: `repeat(${Math.ceil(n / 2)}, 1fr)` }}>
      {Array.from({ length: n }, (_, i) => (
        <i key={i} data-hue={(i * 2 + Math.floor(i / 4)) % 5} data-on={i < on} style={{ ...nth(i), gridColumn: n % 2 && i === n - 1 ? 'span 2' : undefined }}><Shape hue={(i * 3 + Math.floor(i / 4)) % 5} /></i>
      ))}
    </div>
  )
}

