import { CalendarCheck, ChartNoAxesColumn, ListTodo, Plus, Repeat2 } from 'lucide-react'
import { AnimatePresence, motion, MotionConfig } from 'motion/react'
import { Component, Fragment, useEffect, useMemo, useState, type ReactNode } from 'react'
import { haptic, setBars, useBack, useNow } from './lib/device'
import { settingsOf, useStore } from './lib/store'
import { defaultSettings, knownLook, type Habit, type Settings, type Task } from './lib/types'
import { onWidgetAdd } from './lib/widget'
import { HabitSheet } from './HabitSheet'
import { Auth } from './screens/Auth'
import { Habits } from './screens/Habits'
import { Progress } from './screens/Progress'
import { SettingsScreen } from './screens/Settings'
import { Setup } from './screens/Setup'
import { Tasks } from './screens/Tasks'
import { Today } from './screens/Today'
import { TaskSheet, type TaskDraft } from './TaskSheet'
import { UpdatePrompt } from './UpdatePrompt'
import { spring, themeNow, toast, Toasts } from './ui'

const TABS = [['today', 'Today', CalendarCheck], ['tasks', 'Tasks', ListTodo], ['habits', 'Habits', Repeat2], ['progress', 'Progress', ChartNoAxesColumn]] as const
type Tab = (typeof TABS)[number][0]
type Open = { kind: 'task'; task?: Task; siblings?: Task[]; draft?: TaskDraft } | { kind: 'habit'; habit?: Habit; siblings?: Habit[]; draft?: Habit } | null

export interface Nav {
  go: (t: Tab) => void
  settings: () => void
  addTask: () => void
  addHabit: () => void
  editTask: (t: Task, siblings?: Task[]) => void
  editHabit: (h: Habit, siblings?: Habit[]) => void
  /** Wraps a sheet so it can animate out. */
  layer: (sheet: ReactNode) => ReactNode
}

const LOOK = 'tally-look'
const systemDark = matchMedia('(prefers-color-scheme: dark)')
export const isDark = (mode: Settings['mode']) => (mode === 'system' ? systemDark.matches : mode === 'dark')
/** Kept on the device too, so the next launch paints the right colors before any data loads. */
export function applyLook({ theme, mode, accent }: Pick<Settings, 'theme' | 'mode' | 'accent'>) {
  const dark = isDark(mode)
  Object.assign(document.documentElement.dataset, { theme, mode: dark ? 'dark' : 'light', accent })
  themeNow.set(theme)
  localStorage.setItem(LOOK, JSON.stringify({ theme, mode, accent }))
  setBars(dark)
}
export const restoreLook = () => {
  try {
    applyLook(knownLook({ ...defaultSettings, ...JSON.parse(localStorage.getItem(LOOK) ?? '{}') }))
  } catch {
    applyLook(defaultSettings)
  }
}

/** Shows a way back instead of a blank screen if something breaks while drawing. */
export class CrashGuard extends Component<{ children: ReactNode }> {
  state = { broken: false }
  static getDerivedStateFromError = () => ({ broken: true })
  render() {
    if (!this.state.broken) return this.props.children
    return <div className="setup"><main style={{ alignContent: 'center' }}><h1>Tally hit a problem</h1><p className="muted">Your data is safe. Reload to carry on.</p><button className="btn primary" onClick={() => location.reload()}>Reload</button></main></div>
  }
}

export function App() {
  const store = useStore()
  return (
    <MotionConfig reducedMotion="user">
      {store.phase === 'auth' ? <Auth /> : store.phase === 'ready' ? <Main /> : <Waiting slow={store.phase === 'offline'} />}
      <Toasts />
    </MotionConfig>
  )
}

function Waiting({ slow }: { slow: boolean }) {
  const [show, setShow] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setShow(true), 2500)
    return () => clearTimeout(t)
  }, [])
  return <div className="setup"><main style={{ alignContent: 'center' }}>{show && <><h1>Getting your data</h1>{slow && <p className="muted">The first time in a new place needs the internet. After that Tally works offline.</p>}</>}</main></div>
}

export function TabBar({ tab, onTab, onAdd }: { tab: Tab; onTab: (t: Tab) => void; onAdd: () => void }) {
  return (
    <motion.nav layoutRoot className="tabs" aria-label="Main">
      {TABS.map(([id, name, Icon], i) => (
        <Fragment key={id}>
        {i === 2 && <button className="fab" aria-label={tab === 'habits' ? 'Add habit' : 'Add task'} onClick={onAdd}><Plus size={30} strokeWidth={3} /></button>}
        <button aria-current={tab === id ? 'page' : undefined} onClick={() => { haptic.tick(); onTab(id) }}>
          <span className="pip">{tab === id && <motion.i layoutId="pip" transition={spring} />}<Icon size={22} /></span>{name}
        </button>
        </Fragment>
      ))}
    </motion.nav>
  )
}

function Main() {
  const store = useStore()
  const s = settingsOf(store)
  const { now, today } = useNow()
  const [tab, setTab] = useState<Tab>('today')
  const [settings, setSettings] = useState(false)
  const [open, setOpen] = useState<Open>(null)
  const [listId, setListId] = useState<string | null>(null)
  const isNew = store.meta.length === 0

  useEffect(() => {
    if (isNew) return
    applyLook(s)
    const follow = () => applyLook(s)
    systemDark.addEventListener('change', follow)
    return () => systemDark.removeEventListener('change', follow)
  }, [s.theme, s.mode, s.accent, isNew])
  useEffect(() => void scrollTo(0, 0), [tab, settings])
  useBack(() => setTab('today'), tab !== 'today' && !isNew)

  const nav: Nav = useMemo(() => ({
    go: setTab,
    settings: () => { haptic.tick(); setSettings(true) },
    addTask: () => { haptic.tick(); setOpen({ kind: 'task' }) },
    addHabit: () => { haptic.tick(); setOpen({ kind: 'habit' }) },
    editTask: (task, siblings) => setOpen({ kind: 'task', task, siblings }),
    editHabit: (habit, siblings) => setOpen({ kind: 'habit', habit, siblings }),
    layer: (sheet) => <AnimatePresence>{sheet}</AnimatePresence>,
  }), [])

  useEffect(() => onWidgetAdd(() => { setSettings(false); setTab('today'); setOpen({ kind: 'task' }) }), [])

  if (isNew) return <Setup today={today} />
  if (settings) return <SettingsScreen today={today} nav={nav} onClose={() => setSettings(false)} />
  /** Closing with unsaved edits offers them back instead of losing them. */
  const close = (draft?: TaskDraft | Habit) => {
    const was = open
    setOpen(null)
    if (draft && was) toast('Changes discarded', () => setOpen({ ...was, draft } as Open))
  }
  return (
    <>
      <motion.main key={tab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.16, ease: 'easeOut' }}>
        {tab === 'today' && <Today now={now} today={today} nav={nav} />}
        {tab === 'tasks' && <Tasks today={today} nav={nav} listId={listId} setListId={setListId} />}
        {tab === 'habits' && <Habits today={today} nav={nav} />}
        {tab === 'progress' && <Progress today={today} />}
      </motion.main>
      <TabBar tab={tab} onTab={setTab} onAdd={tab === 'habits' ? nav.addHabit : nav.addTask} />
      {nav.layer(open?.kind === 'task' && <TaskSheet key="task" draft={open.draft} task={open.task} siblings={open.siblings} today={today} listId={tab === 'tasks' ? listId : null} onClose={close} />)}
      {nav.layer(open?.kind === 'habit' && <HabitSheet key="habit" draft={open.draft} habit={open.habit} siblings={open.siblings} today={today} onClose={close} />)}
      {/* Waits for an open sheet, so nobody is interrupted mid-edit. */}
      {!open && <UpdatePrompt nav={nav} />}
    </>
  )
}
