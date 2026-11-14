import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Brand } from './brand'
import { Chips } from './registration'
import { categories, categoryName, nameOf } from '../supabase/functions/_shared/model'
import type { Interest } from '../supabase/functions/_shared/model'
import { demo, getClient, sample } from './storage'
import type { RecordEntry } from './storage'

type Stage = 'login' | 'setup' | 'verify' | 'ready'
const fmt = (items: Interest[]) =>
  items.map((i) => categoryName(i.slug) + (i.text ? ' — ' + i.text : '')).join('; ')
function csv(value: string) {
  const safe = /^\s*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value
  return '"' + safe.replaceAll('"', '""') + '"'
}
function exportRows(rows: RecordEntry[], filter: string) {
  const lines = [
    [
      'Submission ID',
      'Submitted at',
      'Type',
      'Household',
      'First name',
      'Last name',
      'Relationship',
      'Age group',
      'Email',
      'Phone',
      'Contact preference',
      'Mailing address',
      'Person interests',
      'Household interests',
      'Emergency contact name',
      'Emergency contact phone',
      'Emergency contact email',
    ],
  ]
  for (const { id, created_at, registration: r } of rows) {
    for (const p of [r.primary, ...r.members]) {
      if (filter && !p.interests.some((i) => i.slug === filter)) continue
      lines.push([
        id,
        created_at,
        r.type,
        r.label || (r.type === 'household' ? nameOf(r.primary) : ''),
        p.first,
        p.last,
        p.relationship,
        p.age,
        p.email,
        p.phone,
        p.preference,
        Object.values(r.address).filter(Boolean).join(', '),
        fmt(p.interests),
        fmt(r.interests),
        p.emergencyContact?.name ?? '',
        p.emergencyContact?.phone ?? '',
        p.emergencyContact?.email ?? '',
      ])
    }
  }
  const url = URL.createObjectURL(
    new Blob(['\ufeff' + lines.map((line) => line.map(csv).join(',')).join('\r\n')], {
      type: 'text/csv;charset=utf-8',
    }),
  )
  const link = document.createElement('a')
  link.href = url
  link.download = 'grace-city-registrations.csv'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
async function loadRecords() {
  if (demo) return [...sample]
  const client = await getClient()
  const { data, error } = await client.rpc('admin_registrations')
  if (error) throw error
  return (data ?? []) as RecordEntry[]
}
export default function Admin() {
  const [stage, setStage] = useState<Stage>('login')
  const [rows, setRows] = useState<RecordEntry[]>([])
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [factor, setFactor] = useState('')
  const [qr, setQr] = useState('')
  const [secret, setSecret] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [type, setType] = useState('')
  const [interest, setInterest] = useState('')
  const [view, setView] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [status, setStatus] = useState('')
  useEffect(() => {
    if (demo) return
    let unsubscribe: (() => void) | undefined
    let active = true
    void getClient()
      .then((client) => {
        if (!active) return
        const { data } = client.auth.onAuthStateChange((event) => {
          if (event === 'SIGNED_OUT') {
            setRows([])
            setView('')
            setStage('login')
          }
        })
        unsubscribe = () => {
          data.subscription.unsubscribe()
          void client.auth.signOut({ scope: 'local' })
        }
      })
      .catch(() => {})
    return () => {
      active = false
      unsubscribe?.()
    }
  }, [])
  async function act(fn: () => Promise<void>, message: string) {
    if (busy) return
    setBusy(true)
    setError('')
    setStatus('')
    try {
      await fn()
    } catch {
      setError(message)
    } finally {
      setBusy(false)
    }
  }
  async function login(e: FormEvent) {
    e.preventDefault()
    await act(async () => {
      if (demo) {
        setRows(await loadRecords())
        setStage('ready')
        return
      }
      const client = await getClient()
      const { error } = await client.auth.signInWithPassword({ email: email.trim(), password })
      if (error) throw error
      setPassword('')
      try {
        const allowed = await client.rpc('admin_is_listed')
        if (allowed.error || allowed.data !== true) throw new Error('Access denied')
        const list = await client.auth.mfa.listFactors()
        if (list.error) throw list.error
        const verified = list.data.totp[0]
        if (verified) {
          setFactor(verified.id)
          setStage('verify')
          return
        }
        for (const pending of list.data.all.filter(
          (item) => item.factor_type === 'totp' && item.status === 'unverified',
        )) {
          const removed = await client.auth.mfa.unenroll({ factorId: pending.id })
          if (removed.error) throw removed.error
        }
        const result = await client.auth.mfa.enroll({
          factorType: 'totp',
          friendlyName: 'Grace City Connect',
        })
        if (result.error) throw result.error
        setFactor(result.data.id)
        setQr(result.data.totp.qr_code)
        setSecret(result.data.totp.secret)
        setStage('setup')
      } catch (err) {
        await client.auth.signOut({ scope: 'local' })
        throw err
      }
    }, 'Sign-in failed. Check your credentials and ask the church to confirm your administrator access.')
  }
  async function verify(e: FormEvent) {
    e.preventDefault()
    await act(async () => {
      const client = await getClient()
      const result = await client.auth.mfa.challengeAndVerify({
        factorId: factor,
        code: code.trim(),
      })
      if (result.error) throw result.error
      try {
        setRows(await loadRecords())
        setStage('ready')
      } catch (err) {
        await client.auth.signOut({ scope: 'local' })
        throw err
      } finally {
        setCode('')
        setQr('')
        setSecret('')
      }
    }, 'Verification failed or dashboard access was denied.')
  }
  async function signOut() {
    await act(async () => {
      setRows([])
      setView('')
      setStage('login')
      setPassword('')
      setCode('')
      setQr('')
      setSecret('')
      if (!demo) {
        const result = await (await getClient()).auth.signOut({ scope: 'local' })
        if (result.error) throw result.error
      }
    }, 'The dashboard was closed. The server could not confirm sign-out.')
  }
  const matching = (items: Interest[]) => items.some((i) => i.slug === interest)
  function filtered(list: RecordEntry[]) {
    const search = query.trim().toLocaleLowerCase()
    return list.filter(
      ({ registration: r }) =>
        (!type || r.type === type) &&
        (!interest || [r.primary, ...r.members].some((p) => matching(p.interests))) &&
        (!search ||
          [
            r.label,
            ...[r.primary, ...r.members].flatMap((p) => [nameOf(p), p.email, p.phone]),
          ].some((v) => v.toLocaleLowerCase().includes(search))),
    )
  }
  const visible = filtered(rows)
  const selected = rows.find((row) => row.id === view)
  const selectedPeople = selected
    ? [selected.registration.primary, ...selected.registration.members]
    : []
  async function remove() {
    if (!selected || !confirm) return
    await act(async () => {
      if (demo) {
        const i = sample.findIndex((row) => row.id === view)
        if (i >= 0) sample.splice(i, 1)
      } else {
        const result = await (await getClient()).rpc('admin_delete_registration', { p_id: view })
        if (result.error || result.data !== true) throw new Error('Delete failed')
      }
      setRows((previous) => previous.filter((row) => row.id !== view))
      setView('')
      setConfirm(false)
      setStatus('Registration deleted.')
    }, 'The registration could not be deleted. Refresh the list and try again.')
  }
  return (
    <>
      <Brand />
      <section className={'panel ' + (stage === 'ready' ? 'admin' : '')}>
        {stage === 'login' && (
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
        )}
        {(stage === 'setup' || stage === 'verify') && (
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
        )}
        {stage === 'ready' && (
          <>
            <div className="admin-heading">
              <div>
                <h1>Admin Dashboard</h1>
                <p>Manage registrations and ministry interests.</p>
              </div>
              <button className="outline compact" disabled={busy} onClick={signOut}>
                Sign out
              </button>
            </div>
            <div className="stats">
              {[
                [rows.reduce((n, r) => n + 1 + r.registration.members.length, 0), 'People'],
                [rows.filter((r) => r.registration.type === 'household').length, 'Households'],
                [
                  rows.filter((r) => r.registration.type === 'individual').length,
                  'Individual registrations',
                ],
                [rows.length, 'Submissions'],
              ].map(([n, label]) => (
                <div key={label}>
                  <strong>{n}</strong>
                  {label}
                </div>
              ))}
            </div>
            <div className="fields">
              <label className="field">
                Search names or contact details
                <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
              </label>
              <label className="field">
                Registration type
                <select value={type} onChange={(e) => setType(e.target.value)}>
                  <option value="">All types</option>
                  <option value="household">Household</option>
                  <option value="individual">Individual</option>
                </select>
              </label>
              <label className="field">
                Person's ministry interest
                <select value={interest} onChange={(e) => setInterest(e.target.value)}>
                  <option value="">All interests</option>
                  {categories.map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="actions">
              <h2>Registrations</h2>
              <button
                className="outline"
                disabled={busy || !visible.length}
                onClick={() =>
                  void act(async () => {
                    const current = await loadRecords()
                    setRows(current)
                    const matches = filtered(current)
                    if (matches.length) exportRows(matches, interest)
                  }, 'Export failed. Confirm that your administrator session is still active.')
                }
              >
                Export results as CSV
              </button>
            </div>
            {visible.length ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Name</th>
                      <th scope="col">Type</th>
                      <th scope="col">{interest ? 'Matching people' : 'Submitted'}</th>
                      <th scope="col">
                        <span className="sr-only">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map(({ id, created_at, registration: r }) => (
                      <tr key={id}>
                        <td>{r.label || nameOf(r.primary)}</td>
                        <td>
                          {r.type === 'household'
                            ? `Household (${r.members.length + 1})`
                            : 'Individual'}
                        </td>
                        <td>
                          {interest
                            ? [r.primary, ...r.members]
                                .filter((p) => matching(p.interests))
                                .map((p) => nameOf(p) + ' · ' + fmt(p.interests))
                                .join(' / ')
                            : new Date(created_at).toLocaleDateString()}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="outline compact"
                            aria-expanded={id === view}
                            aria-label={'View ' + (r.label || nameOf(r.primary))}
                            onClick={() => {
                              setView(id === view ? '' : id)
                              setConfirm(false)
                            }}
                          >
                            View
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="empty">No matching registrations.</p>
            )}
            {selected && (
              <section className="member-card">
                <h2>{selected.registration.label || nameOf(selected.registration.primary)}</h2>
                <p>{new Date(selected.created_at).toLocaleString()}</p>
                <p>{Object.values(selected.registration.address).filter(Boolean).join(', ')}</p>
                {selected.registration.type === 'household' && (
                  <p>
                    <strong>Household interests</strong>{' '}
                    <Chips items={selected.registration.interests} />
                  </p>
                )}
                {selectedPeople.map((p, i) => (
                  <div className="optional" key={i}>
                    <strong>{nameOf(p)}</strong>
                    <p>
                      {[
                        p.relationship,
                        p.age,
                        p.email,
                        p.phone,
                        p.preference && 'Prefers ' + p.preference,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    <Chips items={p.interests} />
                    {p.emergencyContact && (
                      <p>
                        <strong>Emergency contact</strong> · {p.emergencyContact.name} ·{' '}
                        <a href={'tel:' + p.emergencyContact.phone.replace(/[^+\d]/g, '')}>
                          {p.emergencyContact.phone}
                        </a>
                        {p.emergencyContact.email && <> · {p.emergencyContact.email}</>}
                      </p>
                    )}
                  </div>
                ))}
                {confirm ? (
                  <>
                    <p>
                      This permanently deletes the registration and all associated people and
                      interests.
                    </p>
                    <button className="outline" disabled={busy} onClick={remove}>
                      Confirm deletion
                    </button>{' '}
                    <button className="outline" disabled={busy} onClick={() => setConfirm(false)}>
                      Cancel
                    </button>
                  </>
                ) : (
                  <button className="outline" disabled={busy} onClick={() => setConfirm(true)}>
                    Delete registration
                  </button>
                )}
              </section>
            )}
          </>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {status && <p role="status">{status}</p>}
      </section>
    </>
  )
}
