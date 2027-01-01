import { useEffect, useState } from 'react'
import { Phone } from './lib/phone'
import { offered } from './lib/update'
import type { Nav } from './App'
import { Sheet } from './ui'

/** Offers a new release, downloads it, then hands it to Android, which asks once more before installing. */
export function UpdatePrompt({ nav }: { nav: Nav }) {
  const release = offered.use()
  const [percent, setPercent] = useState<number | null>(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    if (!release) return
    const handle = Phone.addListener('progress', (e) => setPercent(e.percent))
    return () => void handle.then((h) => h.remove())
  }, [release])
  const busy = percent !== null
  const update = async () => {
    setError(false)
    setPercent(0)
    try {
      await Phone.install({ url: release!.url })
    } catch (e) {
      console.error(e)
      setError(true)
    }
    setPercent(null)
  }
  const later = () => busy || offered.set(null)
  return nav.layer(release && (
    <Sheet key="update" title={`Tally ${release.version} is here`} onClose={later} foot={<><button className="btn" disabled={busy} onClick={later}>Later</button><button className="btn primary grow" disabled={busy} onClick={update}>{busy ? `Downloading ${percent}%` : 'Update'}</button></>}>
      {release.notes && <p style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{release.notes}</p>}
      <p className="small muted">Your tasks and habits stay as they are. Android asks you to confirm, and the first time you may need to allow Tally to install apps.</p>
      {error && <div className="error" role="alert">The update didn’t download. Check your connection, then try again.</div>}
    </Sheet>
  ))
}
