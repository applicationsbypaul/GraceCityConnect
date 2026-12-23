import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Brand } from './brand'
import { demo, getClient } from './storage'
import type { RecordEntry } from './storage'
import { Dashboard } from './admin/Dashboard'
import type { DashboardFilters } from './admin/Dashboard'
import { SignInForm, VerificationForm } from './admin/SignInForms'
import { loadRecords } from './admin/records'
import { prepareAdminAccess, restoreAdminAccess } from './admin/session'
import type { AdminAccess } from './admin/session'

type AuthenticationStage = 'restoring' | 'login' | 'setup' | 'verify' | 'ready'

export default function Admin() {
  const [filters, setFilters] = useState<DashboardFilters>({ query: '', type: '', interest: '' })
  const [stage, setStage] = useState<AuthenticationStage>(demo ? 'login' : 'restoring')
  const [registrations, setRegistrations] = useState<RecordEntry[]>([])
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [factorId, setFactorId] = useState('')
  const [authenticatorQrCode, setAuthenticatorQrCode] = useState('')
  const [authenticatorSecret, setAuthenticatorSecret] = useState('')
  const [isBusy, setIsBusy] = useState(!demo)
  const [error, setError] = useState('')
  useEffect(() => {
    if (demo) {
      return
    }
    let unsubscribe: (() => void) | undefined
    let active = true
    let hasSignedOut = false
    async function restoreSession() {
      let client: Awaited<ReturnType<typeof getClient>> | undefined
      try {
        client = await getClient()
        if (!active) {
          return
        }
        const { data } = client.auth.onAuthStateChange((event) => {
          if (active && event === 'SIGNED_OUT') {
            hasSignedOut = true
            setRegistrations([])
            setStage('login')
          }
        })
        unsubscribe = () => {
          data.subscription.unsubscribe()
        }
        const access = await restoreAdminAccess()
        if (active && !hasSignedOut) {
          if (access) {
            applyAdminAccess(access)
          } else {
            setStage('login')
          }
        }
      } catch {
        if (active) {
          setRegistrations([])
          setStage('login')
          setError('Your administrator session could not be restored. Please sign in again.')
          await client?.auth.signOut({ scope: 'local' })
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
  function applyAdminAccess(access: AdminAccess) {
    setStage(access.stage)
    if (access.stage === 'ready') {
      setRegistrations(access.records)
    } else {
      setFactorId(access.factorId)
      if (access.stage === 'setup') {
        setAuthenticatorQrCode(access.qrCode)
        setAuthenticatorSecret(access.secret)
      }
    }
  }
  async function runAction(action: () => Promise<void>, message: string) {
    if (isBusy) {
      return
    }
    setIsBusy(true)
    setError('')
    try {
      await action()
    } catch {
      setError(message)
    } finally {
      setIsBusy(false)
    }
  }
  async function login(event: FormEvent) {
    event.preventDefault()
    await runAction(async () => {
      if (demo) {
        setRegistrations(await loadRecords())
        setStage('ready')
        return
      }
      const client = await getClient()
      const { error } = await client.auth.signInWithPassword({ email: email.trim(), password })
      if (error) {
        throw error
      }
      setPassword('')
      try {
        applyAdminAccess(await prepareAdminAccess(client))
      } catch (err) {
        await client.auth.signOut({ scope: 'local' })
        throw err
      }
    }, 'Sign-in failed. Check your credentials and ask the church to confirm your administrator access.')
  }
  async function verify(event: FormEvent) {
    event.preventDefault()
    await runAction(async () => {
      const client = await getClient()
      const result = await client.auth.mfa.challengeAndVerify({
        factorId,
        code: code.trim(),
      })
      if (result.error) {
        throw result.error
      }
      try {
        setRegistrations(await loadRecords())
        setStage('ready')
      } catch (err) {
        await client.auth.signOut({ scope: 'local' })
        throw err
      } finally {
        setCode('')
        setAuthenticatorQrCode('')
        setAuthenticatorSecret('')
      }
    }, 'Verification failed or dashboard access was denied.')
  }
  async function signOut() {
    await runAction(async () => {
      setRegistrations([])
      setStage('login')
      setPassword('')
      setCode('')
      setAuthenticatorQrCode('')
      setAuthenticatorSecret('')
      if (!demo) {
        const result = await (await getClient()).auth.signOut({ scope: 'local' })
        if (result.error) {
          throw result.error
        }
      }
    }, 'The dashboard was closed. The server could not confirm sign-out.')
  }

  return (
    <>
      <Brand />
      <section className={stage === 'ready' ? 'panel admin' : 'panel'}>
        {stage === 'restoring' && <p role="status">Restoring administrator session...</p>}
        {stage === 'login' && (
          <SignInForm
            email={email}
            setEmail={setEmail}
            password={password}
            setPassword={setPassword}
            busy={isBusy}
            login={login}
          />
        )}
        {(stage === 'setup' || stage === 'verify') && (
          <VerificationForm
            stage={stage}
            qr={authenticatorQrCode}
            secret={authenticatorSecret}
            code={code}
            setCode={setCode}
            busy={isBusy}
            verify={verify}
            signOut={signOut}
          />
        )}
        {stage === 'ready' && (
          <Dashboard
            initialRows={registrations}
            signOut={signOut}
            filters={filters}
            setFilters={setFilters}
          />
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </section>
    </>
  )
}
