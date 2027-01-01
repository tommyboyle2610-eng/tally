import { App } from '@capacitor/app'
import { native } from './device'
import { createStore } from './mini'

const LATEST = 'https://api.github.com/repos/tommyboyle2610-eng/tally/releases/latest'
const CHECKED_KEY = 'tally-update-checked'
const CHECK_EVERY = 12 * 60 * 60_000

export interface Release { version: string; notes: string; url: string }
/** The release being offered now, if there is one. */
export const offered = createStore<Release | null>(null)

/** Compares versions number by number, so 1.10 is newer than 1.9. */
export function newer(a: string, b: string) {
  const [x, y] = [a, b].map((v) => v.split('.').map((n) => parseInt(n) || 0))
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0)
  return false
}

/** Turns GitHub's answer into an offer, or null when it holds nothing newer to install. */
export function readRelease(json: unknown, current: string): Release | null {
  const r = json as { tag_name?: string; body?: string | null; assets?: { name: string; browser_download_url: string }[] }
  const version = r.tag_name?.replace(/^v/, '') ?? ''
  const apk = r.assets?.find((a) => a.name.endsWith('.apk'))
  return apk && newer(version, current) ? { version, notes: (r.body ?? '').trim(), url: apk.browser_download_url } : null
}

export const currentVersion = async () => (await App.getInfo()).version

/** Looks on GitHub and offers what it finds. Resolves false when Tally is up to date. */
export async function checkForUpdate() {
  const res = await fetch(LATEST, { headers: { Accept: 'application/vnd.github+json' } })
  // 404 means nothing has been released yet.
  if (!res.ok && res.status !== 404) throw new Error(`GitHub answered ${res.status}`)
  const release = res.ok ? readRelease(await res.json(), await currentVersion()) : null
  localStorage.setItem(CHECKED_KEY, String(Date.now()))
  offered.set(release)
  return release !== null
}

/** Checks when Tally opens or comes back to the front, at most twice a day. "Later" therefore means the next check. */
export function startUpdates() {
  if (!native) return
  const look = () => {
    if (document.visibilityState === 'visible' && Date.now() - Number(localStorage.getItem(CHECKED_KEY)) > CHECK_EVERY) void checkForUpdate().catch(console.warn)
  }
  document.addEventListener('visibilitychange', look)
  look()
}
