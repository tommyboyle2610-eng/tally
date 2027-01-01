import { useEffect, useState } from 'react'
import { haptic } from '../lib/device'
import { askForReminders, CHANNEL, testReminder } from '../lib/notify'
import { Phone, type IconId } from '../lib/phone'
import { checkForUpdate, currentVersion } from '../lib/update'
import { toast } from '../ui'

const NAMES: Record<IconId, string> = { original: 'Original', buddy: 'Buddy', bloc: 'Bloc', comic: 'Comic', blank: 'Blank' }

/** Kept on this phone rather than synced, because Android holds the choice. */
export function IconPicker() {
  const [icons, setIcons] = useState<{ id: IconId; image: string }[]>([])
  const [current, setCurrent] = useState<IconId>()
  useEffect(() => void Phone.icons().then((r) => { setIcons(r.icons); setCurrent(r.current) }).catch(console.error), [])
  const choose = async (id: IconId) => {
    haptic.tick()
    await Phone.setIcon({ id })
    setCurrent(id)
    toast('Your new icon appears when you leave Tally')
  }
  return (
    <div className="field">
      <span className="label">App icon</span>
      <div className="icons" role="radiogroup" aria-label="App icon">
        {icons.map(({ id, image }) => (
          <button type="button" key={id} className="icon" role="radio" aria-checked={id === current} onClick={() => void choose(id)}><img src={image} alt="" />{NAMES[id]}</button>
        ))}
      </div>
      <div className="small muted">Your home screen may take a few seconds to change, or move Tally to a new spot.</div>
    </div>
  )
}

export const ReminderSound = () => (
  <>
    <div><div>Reminder sound</div><div className="small muted">Tally’s own chime, unless you pick another in Android settings.</div></div>
    <div className="row">
      <button className="btn grow" onClick={async () => { if (await askForReminders()) await testReminder(); else toast('Turn on notifications for Tally in Android settings') }}>Hear it</button>
      <button className="btn grow" onClick={() => void Phone.soundSettings({ channel: CHANNEL })}>Change sound</button>
    </div>
  </>
)

export function AppVersion() {
  const [version, setVersion] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => void currentVersion().then(setVersion).catch(console.error), [])
  const check = async () => {
    setBusy(true)
    try {
      if (!(await checkForUpdate())) toast('You have the newest version')
    } catch {
      toast('Couldn’t check. Try again when you’re online')
    }
    setBusy(false)
  }
  return (
    <section className="section stack">
      <h2>Updates</h2>
      <div className="empty"><div className="small">{version && `You have Tally ${version}. `}Tally looks for new versions by itself and asks before updating.</div><button className="btn slim" disabled={busy} onClick={check}>{busy ? 'Checking' : 'Check for updates'}</button></div>
    </section>
  )
}
