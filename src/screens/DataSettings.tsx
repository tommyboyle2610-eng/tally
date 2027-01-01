import { useRef, useState } from 'react'
import { parseBackup, replaceAll, saveBackup } from '../lib/backup'
import { connected, deleteAccount, usesPassword } from '../lib/cloud'
import { haptic, native } from '../lib/device'
import { clearLocal, startLocal, useStore } from '../lib/store'
import { dayInline, iso } from '../lib/dates'
import { Sheet, toast } from '../ui'
import type { Nav } from '../App'

const LAST_BACKUP = 'tally-last-backup'
const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`

/** Backup, restore and deletion. */
export function DataSettings({ today, nav, onGone }: { today: string; nav: Nav; onGone: () => void }) {
  const s = useStore()
  const pick = useRef<HTMLInputElement>(null)
  const [found, setFound] = useState<ReturnType<typeof parseBackup> | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const [last, setLast] = useState(() => localStorage.getItem(LAST_BACKUP))

  const save = async () => {
    haptic.tick()
    try {
      if (!(await saveBackup(today))) return
      const now = iso(new Date())
      localStorage.setItem(LAST_BACKUP, now)
      setLast(now)
      toast(`Saved as tally-${today}.json`)
    } catch (e) {
      console.error(e)
      toast('The backup wasn’t saved. Try another folder.')
    }
  }
  const open = async (file?: File) => {
    if (!file) return
    try {
      setFound(parseBackup(await file.text()))
    } catch (e) {
      console.error(e)
      toast('That file isn’t a Tally backup')
    }
  }
  const restore = () => {
    const undo = replaceAll(found!.data)
    haptic.done()
    setFound(null)
    toast('Backup restored', undo)
  }
  const erase = async () => {
    setError('')
    if (!connected) {
      clearLocal()
      startLocal()
      return onGone()
    }
    setBusy(true)
    try {
      await deleteAccount(usesPassword() ? password : undefined)
    } catch (e) {
      console.error(e)
      const code = (e as { code?: string }).code ?? ''
      setError(/wrong-password|invalid-credential/.test(code) ? 'That password isn’t right.' : 'Your account wasn’t fully deleted. Check your connection, then try again.')
      setBusy(false)
    }
  }
  return (
    <section className="section stack">
      <h2>Your data</h2>
      <div className="small muted">A backup is one file with everything in Tally. Keep it somewhere other than this {native ? 'phone' : 'computer'}.</div>
      <div className="small">{last ? `Last backup: ${dayInline(last, today)}` : 'No backup saved yet'}</div>
      <div className="row">
        <button className="btn grow" onClick={save}>Save a backup</button>
        <button className="btn grow" onClick={() => { haptic.tick(); pick.current!.click() }}>Restore</button>
      </div>
      {/* No file type filter: some Android file apps label .json files as unknown and would grey them out. */}
      <input ref={pick} type="file" hidden onChange={(e) => { void open(e.target.files?.[0]); e.target.value = '' }} />
      <button className="btn danger" onClick={() => { haptic.warn(); setPassword(''); setError(''); setDeleting(true) }}>{connected ? 'Delete account and data' : 'Delete all data'}</button>

      {nav.layer(found && (
        <Sheet key="restore" title="Restore this backup?" onClose={() => setFound(null)} foot={<><button className="btn" onClick={() => setFound(null)}>Cancel</button><button className="btn primary grow" onClick={restore}>Replace everything</button></>}>
          <p>{found.savedAt && `Saved ${new Date(found.savedAt).toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' })}. `}It holds {count(found.data.tasks.length, 'task')} and {count(found.data.habits.length, 'habit')}.</p>
          <p>It replaces the {count(s.tasks.length, 'task')} and {count(s.habits.length, 'habit')} in Tally now{connected && ', on all your devices'}.</p>
          {found.skipped > 0 && <p className="error">{count(found.skipped, 'damaged item')} in the file can’t be restored.</p>}
        </Sheet>
      ))}
      {nav.layer(deleting && (
        <Sheet key="delete" title={connected ? 'Delete your account?' : 'Delete all data?'} onClose={() => busy || setDeleting(false)} foot={<><button className="btn" disabled={busy} onClick={() => setDeleting(false)}>Keep it</button><button className="btn danger grow" disabled={busy || (connected && usesPassword() && !password)} onClick={erase}>{busy ? 'Deleting' : 'Delete everything'}</button></>}>
          <p>This permanently deletes {connected && 'your account and '}{count(s.tasks.length, 'task')}, {count(s.habits.length, 'habit')} and all your history{connected && ', on every device'}. It can’t be undone.</p>
          <button className="btn slim" disabled={busy} onClick={save}>Save a backup first</button>
          {connected && (usesPassword()
            ? <div className="field"><label htmlFor="delete-pw">Your password</label><input id="delete-pw" className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
            : <p className="small muted">Google will ask you to sign in once more, to confirm it’s you.</p>)}
          {error && <div className="error" role="alert">{error}</div>}
        </Sheet>
      ))}
    </section>
  )
}
