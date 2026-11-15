import type { FormEventHandler } from 'react'
import { demo } from '../storage'

type SignInProps = {
  email: string
  setEmail: (value: string) => void
  password: string
  setPassword: (value: string) => void
  busy: boolean
  login: FormEventHandler<HTMLFormElement>
}

export function SignInForm({ email, setEmail, password, setPassword, busy, login }: SignInProps) {
  return (
    <>
      <h1>Administrator sign-in</h1>
      <p className="hint">
        {demo
          ? 'Dashboard contains fictional demo records.'
          : 'For authorized Grace City Church administrators.'}
      </p>
      <form onSubmit={login}>
        {!demo && (
          <>
            <label className="field">
              Email
              <input
                required
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label className="field">
              Password
              <input
                required
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
          </>
        )}
        <button className="primary" disabled={busy}>
          {demo ? 'Open demo dashboard' : 'Sign in'}
        </button>
      </form>
    </>
  )
}

type VerificationProps = {
  stage: 'setup' | 'verify'
  qr: string
  secret: string
  code: string
  setCode: (value: string) => void
  busy: boolean
  verify: FormEventHandler<HTMLFormElement>
  signOut: () => void
}

export function VerificationForm({
  stage,
  qr,
  secret,
  code,
  setCode,
  busy,
  verify,
  signOut,
}: VerificationProps) {
  return (
    <>
      <h1>{stage === 'setup' ? 'Set up two-step verification' : 'Two-step verification'}</h1>
      {stage === 'setup' && (
        <>
          <p>Scan the QR code with your authenticator app or enter the setup key.</p>
          <img src={qr} alt="Authenticator setup QR code" width="180" height="180" />
          <p>
            <code>{secret}</code>
          </p>
        </>
      )}
      <form onSubmit={verify}>
        <label className="field">
          Authenticator code
          <input
            required
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        </label>
        <button className="primary" disabled={busy}>
          Verify
        </button>{' '}
        <button type="button" className="outline" disabled={busy} onClick={signOut}>
          Cancel
        </button>
      </form>
    </>
  )
}
