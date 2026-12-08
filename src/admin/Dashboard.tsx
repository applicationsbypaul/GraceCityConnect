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
  const [expandedRegistrationId, setExpandedRegistrationId] = useState('')
  const [isDeleteConfirmationOpen, setIsDeleteConfirmationOpen] = useState(false)
  const [status, setStatus] = useState('')
  const [rows, setRows] = useState(initialRows)
  const [isBusy, setIsBusy] = useState(false)
  const [error, setError] = useState('')

  async function runAction(fn: () => Promise<void>, message: string) {
    if (isBusy) {
      return
    }
    setIsBusy(true)
    setError('')
    setStatus('')
    try {
      await fn()
    } catch {
      setError(message)
    } finally {
      setIsBusy(false)
    }
  }

  const matchesInterest = (items: Interest[]) => items.some((i) => i.slug === interest)
  function filterRegistrations(list: RecordEntry[]) {
    const search = query.trim().toLocaleLowerCase()
    return list.filter(
      ({ registration: r }) =>
        (!type || r.type === type) &&
        (!interest || [r.primary, ...r.members].some((p) => matchesInterest(p.interests))) &&
        (!search ||
          [
            r.label,
            ...[r.primary, ...r.members].flatMap((p) => [nameOf(p), p.email, p.phone]),
          ].some((v) => v.toLocaleLowerCase().includes(search))),
    )
  }
  const visible = filterRegistrations(rows)
  const selected = rows.find((row) => row.id === expandedRegistrationId)
  const selectedPeople = selected
    ? [selected.registration.primary, ...selected.registration.members]
    : []
  async function handleDeleteRegistration() {
    if (!selected || !isDeleteConfirmationOpen) {
      return
    }
    await runAction(async () => {
      await deleteRecord(expandedRegistrationId)
      setRows((previous) => previous.filter((row) => row.id !== expandedRegistrationId))
      setExpandedRegistrationId('')
      setIsDeleteConfirmationOpen(false)
      setStatus('Registration deleted.')
    }, 'The registration could not be deleted. Refresh the list and try again.')
  }

  async function handleExport() {
    await runAction(async () => {
      const currentRecords = await loadRecords()
      setRows(currentRecords)
      const matchingRecords = filterRegistrations(currentRecords)
      if (matchingRecords.length) {
        exportRows(matchingRecords, interest)
      }
    }, 'Export failed. Confirm that your administrator session is still active.')
  }

  function toggleRegistration(id: string) {
    setExpandedRegistrationId(id === expandedRegistrationId ? '' : id)
    setIsDeleteConfirmationOpen(false)
  }

  return (
    <>
      <div className="admin-heading">
        <div>
          <h1>Admin Dashboard</h1>
          <p>Manage registrations and ministry interests.</p>
        </div>
        <button className="outline compact" disabled={isBusy} onClick={signOut}>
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
        <button className="outline" disabled={isBusy || !visible.length} onClick={handleExport}>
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
                          .filter((p) => matchesInterest(p.interests))
                          .map((p) => nameOf(p) + ' · ' + formatInterests(p.interests))
                          .join(' / ')
                      : new Date(created_at).toLocaleDateString()}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="outline compact"
                      aria-expanded={id === expandedRegistrationId}
                      aria-label={'View ' + (r.label || nameOf(r.primary))}
                      onClick={() => toggleRegistration(id)}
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
          {isDeleteConfirmationOpen ? (
            <>
              <p>
                This permanently deletes the registration and all associated people and interests.
              </p>
              <button className="outline" disabled={isBusy} onClick={handleDeleteRegistration}>
                Confirm deletion
              </button>{' '}
              <button
                className="outline"
                disabled={isBusy}
                onClick={() => setIsDeleteConfirmationOpen(false)}
              >
                Cancel
              </button>
            </>
          ) : (
            <button
              className="outline"
              disabled={isBusy}
              onClick={() => setIsDeleteConfirmationOpen(true)}
            >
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
