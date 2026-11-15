import { useState } from 'react'
import { categories, nameOf } from '../../supabase/functions/_shared/model'
import type { Interest } from '../../supabase/functions/_shared/model'
import { InterestChips } from '../InterestChips'
import type { RecordEntry } from '../storage'
import { exportRows, formatInterests } from './export'
import { deleteRecord, loadRecords } from './records'

export type DashboardFilters = { query: string; type: string; interest: string }

export function Dashboard({
  initialRows,
  signOut,
  filters,
  setFilters,
}: {
  initialRows: RecordEntry[]
  signOut: () => void
  filters: DashboardFilters
  setFilters: (filters: DashboardFilters) => void
}) {
  const { query, type, interest } = filters
  const [view, setView] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [status, setStatus] = useState('')
  const [rows, setRows] = useState(initialRows)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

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
      await deleteRecord(view)
      setRows((previous) => previous.filter((row) => row.id !== view))
      setView('')
      setConfirm(false)
      setStatus('Registration deleted.')
    }, 'The registration could not be deleted. Refresh the list and try again.')
  }

  return (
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
          <input
            type="search"
            value={query}
            onChange={(e) => setFilters({ ...filters, query: e.target.value })}
          />
        </label>
        <label className="field">
          Registration type
          <select value={type} onChange={(e) => setFilters({ ...filters, type: e.target.value })}>
            <option value="">All types</option>
            <option value="household">Household</option>
            <option value="individual">Individual</option>
          </select>
        </label>
        <label className="field">
          Person's ministry interest
          <select
            value={interest}
            onChange={(e) => setFilters({ ...filters, interest: e.target.value })}
          >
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
                    {r.type === 'household' ? `Household (${r.members.length + 1})` : 'Individual'}
                  </td>
                  <td>
                    {interest
                      ? [r.primary, ...r.members]
                          .filter((p) => matching(p.interests))
                          .map((p) => nameOf(p) + ' · ' + formatInterests(p.interests))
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
              <InterestChips items={selected.registration.interests} />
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
              <InterestChips items={p.interests} />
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
                This permanently deletes the registration and all associated people and interests.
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
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {status && <p role="status">{status}</p>}
    </>
  )
}
