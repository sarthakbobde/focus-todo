import { useEffect, useState } from 'react'
import { disablePush, enablePush, getPushState, type PushState } from '../push'
import { authenticate, logout, useAuth } from '../auth'
import { useStore } from '../store'
import { syncNow } from '../sync'

const ERR: Record<string, string> = {
  bad_credentials: 'Wrong email or password', email_taken: 'Email already registered',
  invalid_input: 'Enter a valid email and a password of 8+ characters',
}

export function Account() {
  const { signedIn, email, status, lastSyncedAt, setSession } = useAuth()
  const [em, setEm] = useState('')
  const [pw, setPw] = useState('')
  const [err, setErr] = useState('')

  const submit = async (mode: 'login' | 'register') => {
    setErr('')
    try {
      const t = await authenticate(mode, em.trim(), pw)
      // Local data created while signed out is uploaded to the account on first sign-in.
      useStore.getState().markAllDirty()
      setSession(t, em.trim().toLowerCase())
      setPw('')
    } catch (e) {
      setErr(ERR[(e as Error).message] ?? 'Cannot reach the server')
    }
  }

  if (signedIn) {
    return (
      <div className="account">
        <p>Signed in as <b>{email}</b></p>
        <p>
          {status === 'syncing' ? 'Syncing…' : status === 'offline' ? 'Offline — changes will sync later'
            : status === 'error' ? 'Sync failed — will retry'
            : lastSyncedAt ? `Synced ${new Date(lastSyncedAt).toLocaleTimeString()}` : 'Not synced yet'}
        </p>
        <div className="row">
          <button onClick={syncNow}>Sync now</button>
          <button onClick={async () => { await logout(); useStore.getState().resetData() }}>Sign out</button>
        </div>
      </div>
    )
  }
  return (
    <form className="account" onSubmit={(e) => { e.preventDefault(); submit('login') }}>
      <p>Sign in to sync across devices. Works offline without an account.</p>
      <input type="email" placeholder="Email" value={em} onChange={(e) => setEm(e.target.value)} />
      <input type="password" placeholder="Password" value={pw} onChange={(e) => setPw(e.target.value)} />
      {err && <p className="err">{err}</p>}
      <div className="row"><button>Sign in</button><button type="button" onClick={() => submit('register')}>Register</button></div>
    </form>
  )
}

const PUSH_TEXT: Record<PushState, string> = {
  unsupported: 'This browser cannot receive background notifications.',
  'signed-out': 'Sign in to get a notification when a session ends, even with the app closed.',
  denied: 'Notifications are blocked for this site in your browser settings.',
  off: 'Notify me when a session ends, even with the app closed',
  on: 'Notifications on: you will be alerted even when the app is closed',
}

export function PushToggle() {
  const signedIn = useAuth((s) => s.signedIn)
  const [state, setState] = useState<PushState>('signed-out')
  const [err, setErr] = useState('')
  useEffect(() => { void getPushState().then(setState) }, [signedIn])

  const toggle = async () => {
    setErr('')
    try { if (state === 'on') await disablePush(); else await enablePush() } catch (e) {
      setErr((e as Error).message === 'push_not_configured' ? 'The server has no push keys configured.' : 'Could not change notification settings.')
    }
    setState(await getPushState())
  }
  const usable = state === 'on' || state === 'off'
  return (
    <div className="account">
      <label><input type="checkbox" checked={state === 'on'} disabled={!usable} onChange={toggle} /> {PUSH_TEXT[state]}</label>
      {err && <p className="err" role="alert">{err}</p>}
    </div>
  )
}
