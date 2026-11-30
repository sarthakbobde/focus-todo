import { useState } from 'react'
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
