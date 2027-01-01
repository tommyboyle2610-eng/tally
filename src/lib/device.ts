import { App } from '@capacitor/app'
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core'
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics'
import { useEffect, useRef, useState } from 'react'
import { dayOf } from './dates'
import { settingsOf, useStore } from './store'

export const native = Capacitor.isNativePlatform()
/** What to call the thing Tally is running on. */
export const here = native ? 'phone' : 'browser'
/** Room for side navigation and centered dialogs. Matches the breakpoint in styles.css. */
export const wide = () => matchMedia('(min-width: 900px)').matches
const quiet = (p: Promise<unknown>) => void p.catch(() => {})

export const haptic = {
  tick: () => native && quiet(Haptics.impact({ style: ImpactStyle.Light })),
  grab: () => native && quiet(Haptics.impact({ style: ImpactStyle.Medium })),
  done: () => native && quiet(Haptics.impact({ style: ImpactStyle.Heavy })),
  cheer: () => native && quiet(Haptics.notification({ type: NotificationType.Success })),
  warn: () => native && quiet(Haptics.notification({ type: NotificationType.Warning })),
}

export const setBars = (dark: boolean) => {
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--bg').trim())
  if (native) quiet(SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light }))
}

const backStack: (() => void)[] = []
if (native)
  void App.addListener('backButton', () => {
    const top = backStack[backStack.length - 1]
    if (top) top()
    else void App.minimizeApp()
  })

/** While `active`, Android's back button runs `fn` instead of leaving the app. */
export function useBack(fn: () => void, active = true) {
  const ref = useRef(fn)
  ref.current = fn
  useEffect(() => {
    if (!active) return
    const run = () => ref.current()
    backStack.push(run)
    return () => void backStack.splice(backStack.indexOf(run), 1)
  }, [active])
}

/** Re-renders on the minute and when the app returns to the front, so a new day appears on its own. */
export function useNow() {
  const { dayEnd } = settingsOf(useStore())
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const tick = () => setNow(new Date())
    const t = setInterval(tick, 60_000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])
  return { now, today: dayOf(now, dayEnd) }
}
