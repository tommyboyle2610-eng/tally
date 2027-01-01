import { useSyncExternalStore } from 'react'

/** One shared value that components can read and anything can set. */
export function createStore<T>(value: T) {
  const subs = new Set<() => void>()
  const get = () => value
  return {
    get,
    set(v: T) {
      value = v
      subs.forEach((f) => f())
    },
    use: () =>
      useSyncExternalStore((f) => {
        subs.add(f)
        return () => void subs.delete(f)
      }, get),
  }
}
