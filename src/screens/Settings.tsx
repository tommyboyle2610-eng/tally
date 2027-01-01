import { ArrowLeft, Check } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { allSent, connected, logOut } from '../lib/cloud'
import { haptic, here, native, useBack } from '../lib/device'
import { askForReminders, exactAllowed, notificationsAllowed, openExactSetting } from '../lib/notify'
import { saveSettings, settingsOf, useStore } from '../lib/store'
import type { Accent, Settings as S, Theme } from '../lib/types'
import { pinWidget } from '../lib/widget'
import { Shape } from '../Scenes'
import { Chips, Choices, Sheet, toast, Toggle } from '../ui'
import { timeLabel } from '../lib/dates'
import { isDark, type Nav } from '../App'
import { UpdatePrompt } from '../UpdatePrompt'
import { DataSettings } from './DataSettings'
import { AppVersion, IconPicker, ReminderSound } from './PhoneSettings'

export const ACCENTS: [Accent, string, string, string][] = [
  ['amber', 'Amber', '#f5b83d', '#855400'], ['ice', 'Ice blue', '#74cbf5', '#0a6390'], ['coral', 'Coral', '#ff8f7e', '#b03a29'],
  ['mint', 'Mint', '#6edcaa', '#0f6b47'], ['violet', 'Violet', '#b9a8ff', '#5b43c4'],
]
/** Each theme arrives with the accent it was designed around; any accent can replace it. */
export const THEMES: [Theme, string, string, Accent][] = [
  ['buddies', 'Buddies', 'Habits with faces', 'coral'], ['slate', 'Slate', 'Rings that fill up', 'amber'],
  ['bloc', 'Bloc', 'Shapes and color', 'ice'], ['comic', 'Comic', 'Ink, dots and POW', 'coral'],
  ['blank', 'Blank', 'Words, nothing else', 'ice'],
]

const ownAccent = (id: Theme) => THEMES.find(([t]) => t === id)![3]
/** An accent you picked yourself follows you to the next theme; otherwise the theme brings its own. */
export const accentFor = (id: Theme, now: Pick<S, 'theme' | 'accent'>) => (id === now.theme || now.accent !== ownAccent(now.theme) ? now.accent : ownAccent(id))
type Part = { value: S; onChange: (p: Partial<S>) => void }

export const TonePicker = ({ value, onChange }: Part) => (
  <Choices label="Tone" value={value.tone} onChange={(tone) => onChange({ tone })} options={[
    ['gentle', 'Gentle', 'Small celebrations. Missed days stay neutral.'],
    ['motivating', 'Motivating', 'Milestones and a push to keep going.'],
    ['strict', 'Strict', 'Misses and overdue tasks stand out.'],
    ['silent', 'Silent', 'Just a record. No celebrations.'],
  ]} />
)
/** Bloc shows its own artwork; the rest are drawn in CSS. */
const Mini = ({ id }: { id: Theme }) => (
  <span className={`mini-${id}`}>
    {id === 'bloc' ? [0, 2, 1, 4].map((n) => <i key={n} data-hue={n}><Shape hue={n} /></i>)
      : [0, 1, 2].map((n) => <i key={n} data-hue={['slate', 'blank'].includes(id) ? undefined : n * 2 % 5} />)}
  </span>
)
export function LookPicker({ value, onChange }: Part) {
  const row = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const on = row.current!.querySelector('[aria-checked="true"]')!
    row.current!.scrollLeft += on.getBoundingClientRect().left - row.current!.getBoundingClientRect().left - 24
  }, [])
  return (
  <>
    <div className="field">
      <span className="label">Theme</span>
      <div className="themes" ref={row} role="radiogroup" aria-label="Theme">
        {THEMES.map(([id, name, about]) => (
          <button type="button" key={id} className="theme" role="radio" aria-checked={id === value.theme} onClick={() => { haptic.tick(); if (id !== value.theme) onChange({ theme: id, accent: accentFor(id, value) }) }}>
            <span className="mini" data-theme={id} data-mode={isDark(value.mode) ? 'dark' : 'light'} data-accent={accentFor(id, value)} aria-hidden>
              <b>Friday</b>
              <Mini id={id} />
              <span className="mini-tasks"><i /><i /></span>
            </span>
            <span><span style={{ fontWeight: 800 }}>{name}</span><span className="small muted" style={{ display: 'block' }}>{about}</span></span>
          </button>
        ))}
      </div>
    </div>
    <Chips label="Brightness" value={value.mode} onChange={(mode) => onChange({ mode })} options={[['dark', 'Dark'], ['light', 'Light'], ['system', native ? 'Match phone' : 'Match device']]} />
    {/* Blank is one-color by design. */}
    {value.theme !== 'blank' && <div className="field">
      <span className="label">Accent</span>
      <div className="swatches" role="radiogroup" aria-label="Accent">
        {ACCENTS.map(([id, name, dark, light]) => (
          <button type="button" key={id} className="swatch" role="radio" aria-checked={id === value.accent} aria-label={name}
            style={{ background: isDark(value.mode) ? dark : light }} onClick={() => { haptic.tick(); onChange({ accent: id }) }}>
            {id === value.accent && <Check strokeWidth={3.5} />}
          </button>
        ))}
      </div>
    </div>}
  </>
  )
}
export const DetailPicker = ({ value, onChange }: Part) => (
  <Choices label="Task detail" value={value.taskDetail} onChange={(taskDetail) => onChange({ taskDetail })} options={[
    ['full', 'Full', 'Time, priority, notes, subtasks and repeats.'],
    ['medium', 'Medium', 'Time, priority and notes.'],
    ['bare', 'Bare', 'A name and a day.'],
  ]} />
)

export function SettingsScreen({ today, onClose, nav }: { today: string; onClose: () => void; nav: Nav }) {
  const store = useStore()
  const s = settingsOf(store)
  const [exact, setExact] = useState(true)
  const [allowed, setAllowed] = useState(true)
  const wanted = s.summaryAt !== null || store.habits.some((h) => h.remindAt) || store.tasks.some((t) => t.remind && !t.done)
  const [confirm, setConfirm] = useState(false)
  useBack(onClose)
  useEffect(() => {
    const check = () => {
      void exactAllowed().then(setExact).catch(() => {})
      void notificationsAllowed().then(setAllowed).catch(() => {})
    }
    check()
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [])
  const sync = {
    local: `Sync isn’t connected in this build. Everything stays in this ${here}.`,
    synced: 'Synced', saving: 'Saved here. Sends when you’re online.', error: 'Sync stopped. Close and reopen Tally to retry.',
  }[store.sync]
  return (
    <div className="screen" style={{ paddingBottom: 'calc(var(--safe-bottom) + 40px)' }}>
      <header style={{ justifyContent: 'flex-start' }}><button className="icon-btn" aria-label="Back" onClick={onClose}><ArrowLeft /></button><h1>Settings</h1></header>
      <section className="stack">
        <h2>Account</h2>
        <div className="empty">
          {store.email && <div className="cut" style={{ maxWidth: '100%' }}>{store.email}</div>}
          <div className={store.sync === 'error' ? 'error' : 'muted small'}>{sync}</div>
          {connected && <button className="btn slim" onClick={async () => { if (await allSent()) await logOut(true); else setConfirm(true) }}>Sign out</button>}
        </div>
      </section>
      <section className="section stack"><h2>Look</h2><LookPicker value={s} onChange={saveSettings} /></section>
      {native && <section className="section stack">
        <h2>Home screen</h2>
        <IconPicker />
        <div className="empty"><div className="small">See today’s habits and tasks on your home screen, and tick them off there.</div><button className="btn slim" onClick={async () => { if (!(await pinWidget())) toast('Hold an empty spot on your home screen, then choose Widgets') }}>Add the widget</button></div>
      </section>}
      <section className="section stack">
        <h2>Notifications</h2>
        <div className="setting">
          <div><div>Morning summary</div><div className="small muted">{s.summaryAt ? `Every day at ${timeLabel(s.summaryAt)}` : 'One message listing your day'}</div></div>
          <Toggle on={s.summaryAt !== null} label="Morning summary" onChange={async (on) => {
            if (on && !(await askForReminders())) return toast('Turn on notifications for Tally in Android settings')
            saveSettings({ summaryAt: on ? '08:00' : null })
          }} />
        </div>
        {s.summaryAt && <input type="time" className="input" aria-label="Summary time" value={s.summaryAt} onChange={(e) => e.target.value && saveSettings({ summaryAt: e.target.value })} />}
        {native && <ReminderSound />}
        {!native && <div className="small muted">Reminders go off on your Android phone, not in the browser. Open Tally there after changing one.</div>}
        {!allowed && wanted && (
          <div className="empty"><div className="small">Your reminders can’t appear because notifications are off for Tally on this phone.</div><button className="btn slim" onClick={async () => { const ok = await askForReminders(); setAllowed(ok); if (!ok) toast('Turn on notifications for Tally in Android settings') }}>Turn on notifications</button></div>
        )}
        {native && !exact && (
          <div className="empty"><div className="small">Android may delay reminders by several minutes until you allow exact alarms.</div><button className="btn slim" onClick={() => void openExactSetting()}>Allow exact alarms</button></div>
        )}
      </section>
      <section className="section stack"><h2>Tone</h2><TonePicker value={s} onChange={saveSettings} /></section>
      <section className="section stack"><h2>Task detail</h2><DetailPicker value={s} onChange={saveSettings} /></section>
      <section className="section stack">
        <h2>Late nights</h2>
        <div className="small muted">{s.dayEnd ? `From now on, anything you do before ${timeLabel(`0${s.dayEnd}:00`)} still counts for the day before. Reminders set for those hours come at the end of their day.` : 'Up late? Let your day run past midnight.'}</div>
        <Chips label="My day ends at" value={s.dayEnd} onChange={(dayEnd) => saveSettings({ dayEnd })} options={[0, 1, 2, 3, 4].map((h) => [h, h ? timeLabel(`0${h}:00`) : 'Midnight'])} />
      </section>
      <DataSettings today={today} nav={nav} onGone={onClose} />
      {native && <AppVersion />}
      {native && <UpdatePrompt nav={nav} />}
      {nav.layer(confirm && (
        <Sheet title="Sign out with unsent changes?" onClose={() => setConfirm(false)} foot={<><button className="btn" onClick={() => setConfirm(false)}>Stay signed in</button><button className="btn primary" onClick={() => void logOut(false)}>Sign out</button></>}>
          <p>Some changes haven’t reached your account yet. They stay in this {here} and send the next time you sign in here.</p>
        </Sheet>
      ))}
    </div>
  )
}
