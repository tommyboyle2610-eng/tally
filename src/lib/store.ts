import { createContext, useContext, useSyncExternalStore } from 'react'
import { defaultSettings, knownLook, type Coll, type Data, type Settings } from './types'

export type Write = { coll: Coll; id: string; data: Record<string, unknown> | null }
export interface Backend {
  /** Applies every write together. Patches merge into existing documents; null deletes. */
  write(writes: Write[]): Promise<void>
  stop(): void
}

export interface State extends Data {
  /** 'auth' = needs sign-in, 'offline' = first sync on this device needs a connection. */
  phase: 'loading' | 'auth' | 'offline' | 'ready'
  /** 'local' means this build has no Firebase project, so data stays on the phone. */
  sync: 'local' | 'synced' | 'saving' | 'error'
  email: string | null
}

export const emptyData = (): Data => ({ tasks: [], habits: [], entries: [], lists: [], meta: [] })
const COLLS = Object.keys(emptyData()) as Coll[]

let state: State = { ...emptyData(), phase: 'loading', sync: 'local', email: null }
const subs = new Set<() => void>()
let backend: Backend | null = null

export const getState = () => state
export const setState = (p: Partial<State>) => {
  state = { ...state, ...p }
  subs.forEach((f) => f())
}
export const subscribe = (f: () => void) => {
  subs.add(f)
  return () => void subs.delete(f)
}
/** Lets setup draw real screens from sample data. Saving still goes to the real store, so keep those screens inert. */
export const SampleState = createContext<State | null>(null)
export const useStore = () => {
  const real = useSyncExternalStore(subscribe, getState)
  return useContext(SampleState) ?? real
}
export const settingsOf = (s: State): Settings => knownLook({ ...defaultSettings, ...s.meta[0] })
export const useBackend = (b: Backend | null) => {
  backend?.stop()
  backend = b
}

let onError: (e: unknown) => void = console.error
export const reportError = (e: unknown) => onError(e)
export const setErrorHandler = (f: typeof onError) => void (onError = f)

export const uid = () => crypto.randomUUID()
export const write = (...writes: Write[]) => void backend?.write(writes).catch((e) => onError(e))
export const put = <C extends Coll>(coll: C, doc: Partial<Data[C][number]> & { id: string }) =>
  write({ coll, id: doc.id, data: { ...doc } })
/** Changes part of a document. Does nothing if it was deleted meanwhile, for example on another phone. */
export const patch = <C extends Coll>(coll: C, doc: Partial<Data[C][number]> & { id: string }) => {
  if ((state[coll] as { id: string }[]).some((x) => x.id === doc.id)) put(coll, doc)
}
export const remove = (coll: Coll, id: string) => write({ coll, id, data: null })
export const saveSettings = (p: Partial<Settings>) => put('meta', { ...settingsOf(state), ...p, id: 'settings' })

const KEY = 'tally-data'
export const readLocal = (): Data => {
  try {
    return { ...emptyData(), ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
  } catch {
    return emptyData()
  }
}
export const clearLocal = () => localStorage.removeItem(KEY)
export const hasAny = (d: Data) => COLLS.some((c) => d[c].length > 0)
export const allWrites = (d: Data): Write[] =>
  COLLS.flatMap((coll) => d[coll].map((doc) => ({ coll, id: doc.id, data: { ...doc } })))

/** Keeps everything on this phone, for builds with no Firebase project. */
export function startLocal() {
  useBackend({
    async write(writes) {
      const next: Record<string, { id: string }[]> = {}
      for (const c of COLLS) next[c] = [...state[c]]
      for (const { coll, id, data } of writes) {
        const i = next[coll].findIndex((x) => x.id === id)
        if (data === null) {
          if (i >= 0) next[coll].splice(i, 1)
        } else if (i >= 0) next[coll][i] = { ...next[coll][i], ...data }
        else next[coll].push({ ...data, id })
      }
      localStorage.setItem(KEY, JSON.stringify(next))
      setState(next as unknown as Data)
    },
    stop() {},
  })
  setState({ ...readLocal(), phase: 'ready', sync: 'local', email: null })
}
