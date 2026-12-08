import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Brand } from './brand'
import { RegistrationForm } from './registration'
import { Verification } from './registration/Verification'
import { clearClaim, demo, getMemberClient, readClaim, sample } from './storage'
import type { RecordEntry } from './storage'
import { signOutMember, updateMemberIdentity } from './memberSession'
import { HouseholdCards } from './HouseholdCards'
import { MemberEditor } from './MemberEditor'
import { memberStorage } from './memberStorage'
import { demoAccount, demoOwners } from './demoAccount'

window.addEventListener('grace-member-signed-out', () => demoAccount.signOut())

export default function Member() {
  const [email, setEmail] = useState(readClaim()?.email ?? '')
  const [code, setCode] = useState('')
  const [isCodeSent, setIsCodeSent] = useState(false)
  const [isSignedIn, setIsSignedIn] = useState(false)
  const [records, setRecords] = useState<RecordEntry[]>([])
  const [editingRegistration, setEditingRegistration] = useState<RecordEntry>()
  const [selectedMember, setSelectedMember] = useState<{ row: RecordEntry; index: number }>()
  const [isBusy, setIsBusy] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [turnstileToken, setTurnstileToken] = useState('')
  const [verificationAttempt, setVerificationAttempt] = useState(0)
  const [rememberDevice, setRememberDevice] = useState(false)

  async function loadRegistrations() {
    if (demo) {
      const records = sample.filter((r) => demoOwners.get(r.id) === demoAccount.email)
      setRecords(records)
      demoAccount.save()
      if (demoAccount.email) {
        updateMemberIdentity(demoAccount.email, records)
      }
      return
    }
    const client = await getMemberClient()
    const { data, error } = await client.rpc('member_registrations')
    if (error) {
      throw new Error(
        'Could not load your information. Please sign in again or contact the church office.',
      )
    }
    setRecords(data ?? [])
    const { data: session } = await client.auth.getSession()
    if (session.session) {
      updateMemberIdentity(session.session.user.email ?? '', data ?? [])
    }
  }

  useEffect(() => {
    let active = true
    if (demo) {
      setIsSignedIn(Boolean(demoAccount.email))
      if (demoAccount.email) {
        void loadRegistrations()
      }
      setIsBusy(false)
      return
    }
    let unsubscribe: (() => void) | undefined
    async function restoreSession() {
      try {
        const client = await getMemberClient()
        const { data } = await client.auth.getSession()
        if (!active) {
          return
        }
        const subscription = client.auth.onAuthStateChange((event) => {
          if (event === 'SIGNED_OUT' && active) {
            setRecords([])
            setEditingRegistration(undefined)
            setSelectedMember(undefined)
            setIsSignedIn(false)
          }
        })
        unsubscribe = () => subscription.data.subscription.unsubscribe()
        if (data.session) {
          setIsSignedIn(true)
          setEmail(data.session.user.email ?? '')
          await loadRegistrations()
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Account unavailable.')
        }
      } finally {
        if (active) {
          setIsBusy(false)
        }
      }
    }

    void restoreSession()

    return () => {
      active = false
      unsubscribe?.()
    }
  }, [])

  useEffect(() => {
    function signedOut() {
      setRecords([])
      setEditingRegistration(undefined)
      setSelectedMember(undefined)
      setIsSignedIn(false)
      setIsCodeSent(false)
      setCode('')
      setMessage('')
    }
    window.addEventListener('grace-member-signed-out', signedOut)
    return () => window.removeEventListener('grace-member-signed-out', signedOut)
  }, [])

  async function runAction(action: () => Promise<void>) {
    if (isBusy) {
      return
    }
    setIsBusy(true)
    setError('')
    setMessage('')
    try {
      await action()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Please try again.')
    } finally {
      setIsBusy(false)
    }
  }
  async function sendSignInCode() {
    await runAction(async () => {
      if (!demo) {
        const client = await getMemberClient()
        const { error } = await client.auth.signInWithOtp({
          email: email.trim(),
          options: { shouldCreateUser: true, captchaToken: turnstileToken },
        })
        setTurnstileToken('')
        setVerificationAttempt((n) => n + 1)
        if (error) {
          throw new Error(
            'Could not send a code. Wait a minute and try again, or contact the church office.',
          )
        }
      }
      setIsCodeSent(true)
      setCode('')
      setMessage(
        demo
          ? 'Demo only: enter 123456. No email was sent.'
          : 'Check your email for a sign-in code. Use the newest code before it expires.',
      )
    })
  }
  async function verifySignInCode() {
    await runAction(async () => {
      memberStorage.choose(rememberDevice)
      if (demo) {
        if (code !== '123456') {
          throw new Error('For this demo, enter 123456.')
        }
        demoAccount.signIn(email.trim().toLowerCase())
      } else {
        const client = await getMemberClient()
        const { error } = await client.auth.verifyOtp({
          email: email.trim(),
          token: code.trim(),
          type: 'email',
        })
        if (error) {
          throw new Error('That code is invalid or expired. Try again or request a new code.')
        }
      }
      setIsSignedIn(true)
      setCode('')
      await loadRegistrations()
    })
  }
  async function linkRegistration() {
    await runAction(async () => {
      const receipt = readClaim()
      if (!receipt) {
        throw new Error(
          'This browser no longer has the registration receipt. Contact the church office for help.',
        )
      }
      if (demo) {
        if (demoAccount.email !== receipt.email.toLowerCase()) {
          throw new Error('Sign in with the primary contact’s email address.')
        }
        const owner = demoOwners.get(receipt.id)
        if (owner && owner !== demoAccount.email) {
          throw new Error('This registration is already linked.')
        }
        demoOwners.set(receipt.id, demoAccount.email)
      } else {
        const client = await getMemberClient()
        const { error } = await client.rpc('claim_registration', {
          p_id: receipt.id,
          p_token: receipt.token,
        })
        if (error) {
          throw new Error(
            'Could not link this registration. Use the primary contact’s email within 24 hours of submitting, or contact the church office.',
          )
        }
      }
      clearClaim()
      await loadRegistrations()
      setMessage('Your registration is now linked to your account.')
    })
  }
  async function handleSignOut() {
    await runAction(async () => {
      await signOutMember()
      demoAccount.signOut()
      setRecords([])
      setEditingRegistration(undefined)
      setSelectedMember(undefined)
      setIsSignedIn(false)
      setIsCodeSent(false)
      setCode('')
    })
  }
  function resetCodeRequest() {
    setIsCodeSent(false)
    setCode('')
    setMessage('')
    setTurnstileToken('')
    setVerificationAttempt((attempt) => attempt + 1)
  }

  function handleSignInSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void (isCodeSent ? verifySignInCode() : sendSignInCode())
  }

  function closeMemberEditor() {
    setSelectedMember(undefined)
  }

  function handleMemberSaved() {
    closeMemberEditor()
    void runAction(async () => {
      await loadRegistrations()
      setMessage('Your changes have been saved.')
    })
  }

  function closeHouseholdEditor() {
    setEditingRegistration(undefined)
    void runAction(loadRegistrations)
  }

  function editMember(record: RecordEntry, index: number) {
    setSelectedMember({ row: structuredClone(record), index })
  }

  function editHousehold(record: RecordEntry) {
    setEditingRegistration(structuredClone(record))
  }

  if (selectedMember) {
    return (
      <MemberEditor
        row={selectedMember.row}
        index={selectedMember.index}
        close={closeMemberEditor}
        saved={handleMemberSaved}
      />
    )
  }
  if (editingRegistration) {
    return (
      <RegistrationForm
        key={editingRegistration.id}
        type={editingRegistration.registration.type}
        initial={editingRegistration}
        onSaved={closeHouseholdEditor}
      />
    )
  }
  return (
    <>
      <Brand />
      <section className="panel">
        <h1>
          {isSignedIn
            ? 'My household'
            : readClaim()
              ? 'Create your account or sign in'
              : 'Member sign-in'}
        </h1>
        {!isSignedIn ? (
          <>
            <p>
              Use an email code to sign in. No password needed. After registering, use the primary
              contact’s email to connect your information.
            </p>
            <form onSubmit={handleSignInSubmit}>
              <label className="field">
                Email address
                <input
                  type="email"
                  autoComplete="email"
                  required
                  maxLength={254}
                  value={email}
                  disabled={isCodeSent || isBusy}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              {isCodeSent ? (
                <label className="field">
                  Sign-in code
                  <input
                    required
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={10}
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                  />
                </label>
              ) : (
                !demo && <Verification key={verificationAttempt} set={setTurnstileToken} />
              )}
              <label className="check">
                <input
                  type="checkbox"
                  checked={rememberDevice}
                  disabled={isBusy}
                  onChange={(e) => setRememberDevice(e.target.checked)}
                  aria-describedby="remember-device-help"
                />
                Remember this device
              </label>
              <p id="remember-device-help" className="hint">
                Stay signed in after closing your browser. Use only on a personal device; anyone
                using this browser profile could access your household.
              </p>
              <div className="actions">
                <button
                  className="primary"
                  disabled={isBusy || (!isCodeSent && !demo && !turnstileToken)}
                >
                  {isBusy ? 'Please wait…' : isCodeSent ? 'Verify and sign in' : 'Email me a code'}
                </button>
                {isCodeSent && (
                  <button
                    type="button"
                    className="outline"
                    disabled={isBusy}
                    onClick={resetCodeRequest}
                  >
                    Change email or request a new code
                  </button>
                )}
              </div>
            </form>
          </>
        ) : (
          <>
            <p>
              Signed in as {demo ? demoAccount.email : email}. You can manage only registrations
              linked to your account.
            </p>
            {readClaim() && (
              <div className="member-card">
                <h2>Connect your registration</h2>
                <p>
                  Link the registration you just submitted. You will be able to view and edit
                  everyone listed, including their emergency contacts. Confirm you have permission
                  from the adults listed.
                </p>
                <button className="primary" disabled={isBusy} onClick={linkRegistration}>
                  Link my registration
                </button>
              </div>
            )}
            {!isBusy && records.length === 0 && (
              <div className="member-empty">
                <p>
                  No linked registrations yet. Get started by adding information for yourself or
                  your family.
                </p>
                <div className="actions member-actions">
                  <a href="#individual" className="button primary">
                    Create a single account
                  </a>
                  <a href="#household" className="button primary">
                    Create a family account
                  </a>
                </div>
                <p className="hint">
                  Already submitted your information? Contact the church office for help connecting
                  your existing registration.
                </p>
              </div>
            )}
            {records.map((row) => (
              <HouseholdCards
                key={row.id}
                row={row}
                disabled={isBusy}
                onUpdateMember={(index) => editMember(row, index)}
                onUpdateAll={() => editHousehold(row)}
              />
            ))}
          </>
        )}
        {message && <p role="status">{message}</p>}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="actions member-actions">
          <a href="#" className="button outline">
            <span aria-hidden="true">←</span> Back to welcome
          </a>
          {isSignedIn && (
            <button type="button" className="outline" disabled={isBusy} onClick={handleSignOut}>
              Sign out
            </button>
          )}
        </div>
      </section>
    </>
  )
}
