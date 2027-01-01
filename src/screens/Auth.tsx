import { useState } from 'react'
import { authMessage, googleAvailable, resetPassword, signIn, signInWithGoogle, signUp } from '../lib/cloud'
import { Tally, toast } from '../ui'

export function Auth() {
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const run = async (f: () => Promise<unknown>) => {
    setBusy(true)
    setError('')
    try {
      await f()
    } catch (e) {
      console.error(e)
      // Closing Google's own window isn't an error worth showing.
      if (!/cancel/i.test(String((e as Error).message))) setError(authMessage(e))
    }
    setBusy(false)
  }
  return (
    <div className="setup">
      <main style={{ alignContent: 'center' }}>
        <Tally count={5} height={56} />
        <div><h1>Tally</h1><p className="muted">Tasks and habits, kept in step on every device.</p></div>
        {googleAvailable && <button className="btn wide" disabled={busy} onClick={() => run(signInWithGoogle)}>Continue with Google</button>}
        <form className="stack" onSubmit={(e) => { e.preventDefault(); void run(() => (mode === 'in' ? signIn : signUp)(email.trim(), password)) }}>
          <div className="field"><label htmlFor="email">Email</label><input id="email" className="input" type="email" autoComplete="email" autoCapitalize="none" required value={email} onChange={(e) => setEmail(e.target.value)} enterKeyHint="next" /></div>
          <div className="field"><label htmlFor="pw">Password</label><input id="pw" className="input" type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} enterKeyHint="go" /></div>
          {error && <div className="error" role="alert">{error}</div>}
          <button className="btn primary wide" disabled={busy}>{busy ? 'One moment' : mode === 'in' ? 'Sign in' : 'Create account'}</button>
        </form>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <button className="btn slim" onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setError('') }}>{mode === 'in' ? 'Create account' : 'I have an account'}</button>
          {mode === 'in' && <button className="btn slim" disabled={busy} onClick={() => (email.trim() ? run(async () => { await resetPassword(email.trim()); toast('Check your email for a reset link') }) : setError('Enter your email first, then reset the password.'))}>Reset password</button>}
        </div>
      </main>
    </div>
  )
}
