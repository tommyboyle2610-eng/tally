export type Repeat = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly'

export interface Task {
  id: string
  title: string
  due: string | null
  time: string | null
  priority: 0 | 1 | 2 | 3
  notes: string
  subtasks: { id: string; text: string; done: boolean }[]
  repeat: Repeat
  listId: string | null
  remind: boolean
  /** Minutes before the due time to remind. Missing on tasks made before this existed. */
  remindBefore?: number
  done: boolean
  doneAt: number | null
  /** The follow-up created when a repeating task was completed, so undo can remove it. */
  nextId: string | null
  /** Day of the month a monthly task belongs to, kept when a short month or a reschedule moves it. */
  monthDay: number | null
  order: number
}

export type Schedule =
  | { kind: 'daily' }
  | { kind: 'weekdays'; days: number[] }
  | { kind: 'every'; n: number }

export interface Habit {
  id: string
  name: string
  type: 'check' | 'minutes' | 'quit'
  target: number
  schedule: Schedule
  start: string
  remindAt: string | null
  pauses: { from: string; to: string | null }[]
  order: number
  /** Index of the habit's own color, used by themes that color habits. Missing on habits made before themes. */
  hue?: number
}
export const HUES = 5
export const hueOf = (h: Habit) => h.hue ?? [...h.id].reduce((n, c) => n + c.charCodeAt(0), 0) % HUES

/** One habit on one day. The id is `${habitId}_${date}`, so two devices never create duplicates. */
export interface Entry {
  id: string
  habitId: string
  date: string
  value: number
  kind: 'log' | 'rest' | 'slip'
}

export interface List {
  id: string
  name: string
  color: string
  order: number
}

export type Tone = 'gentle' | 'motivating' | 'strict' | 'silent'
export type Accent = 'amber' | 'ice' | 'coral' | 'mint' | 'violet'

export const THEME_IDS = ['buddies', 'slate', 'bloc', 'comic', 'blank'] as const
export type Theme = (typeof THEME_IDS)[number]
export interface Settings {
  id: 'settings'
  theme: Theme
  tone: Tone
  mode: 'dark' | 'light' | 'system'
  accent: Accent
  taskDetail: 'full' | 'medium' | 'bare'
  summaryAt: string | null
  /** Hour after midnight when the day rolls over, 0 to 4. */
  dayEnd: number
}

export interface Data {
  tasks: Task[]
  habits: Habit[]
  entries: Entry[]
  lists: List[]
  meta: Settings[]
}
export type Coll = keyof Data

export const defaultSettings: Settings = {
  id: 'settings',
  tone: 'gentle',
  theme: 'buddies',
  mode: 'dark',
  accent: 'coral',
  taskDetail: 'full',
  summaryAt: null,
  dayEnd: 0,
}

/** Saved settings and backups can name a theme that no longer exists. Those get the default look. */
export const knownLook = <T extends Pick<Settings, 'theme' | 'accent'>>(s: T): T =>
  THEME_IDS.includes(s.theme) ? s : { ...s, theme: defaultSettings.theme, accent: defaultSettings.accent }
