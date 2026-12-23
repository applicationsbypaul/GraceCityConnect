import { useState } from 'react'
import { categories, nameOf } from '../../supabase/functions/_shared/model'
import type { Interest } from '../../supabase/functions/_shared/model'
import { InterestChips } from '../InterestChips'
import type { RecordEntry } from '../storage'
import { exportRows, formatInterests } from './export'
import { deleteRecord, loadRecords } from './records'
import { findDuplicateRegistrations } from './duplicateRegistrations'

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

  const matchesInterest = (items: Interest[]) => items.some((item) => item.slug === interest)
  function filterRegistrations(list: RecordEntry[]) {
    const search = query.trim().toLocaleLowerCase()
    return list.filter(
      ({ registration }) =>
        (!type || registration.type === type) &&
        (!interest ||
          [registration.primary, ...registration.members].some((person) =>
            matchesInterest(person.interests),
          )) &&
        (!search ||
          [
            registration.label,
            ...[registration.primary, ...registration.members].flatMap((person) => [
              nameOf(person),
              person.email,
              person.phone,
            ]),
          ].some((value) => value.toLocaleLowerCase().includes(search))),
    )
  }
  const visible = filterRegistrations(rows)
  const duplicateRegistrationIds = findDuplicateRegistrations(rows)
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
          [
            rows.reduce(
              (count, registration) => count + 1 + registration.registration.members.length,
              0,
            ),
            'People',
          ],
          [
            rows.filter((registration) => registration.registration.type === 'household').length,
            'Households',
          ],
          [
            rows.filter((registration) => registration.registration.type === 'individual').length,
            'Individual registrations',
          ],
          [rows.length, 'Submissions'],
        ].map(([count, label]) => (
          <div key={label}>
            <strong>{count}</strong>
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
      {duplicateRegistrationIds.size > 0 && (
        <p className="hint" role="status">
          {duplicateRegistrationIds.size} registrations share a primary email. Review possible
          duplicates before making changes; matching email does not establish household ownership.
        </p>
      )}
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
              {visible.map(({ id, created_at, registration }) => (
                <tr key={id}>
                  <td>
                    {registration.label || nameOf(registration.primary)}
                    {duplicateRegistrationIds.has(id) && (
                      <span className="chips">
                        <span>Possible duplicate email</span>
                      </span>
                    )}
                  </td>
                  <td>
                    {registration.type === 'household'
                      ? `Household (${registration.members.length + 1})`
                      : 'Individual'}
                  </td>
                  <td>
                    {interest
                      ? [registration.primary, ...registration.members]
                          .filter((person) => matchesInterest(person.interests))
                          .map(
                            (person) => nameOf(person) + ' · ' + formatInterests(person.interests),
                          )
                          .join(' / ')
                      : new Date(created_at).toLocaleDateString()}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="outline compact"
                      aria-expanded={id === expandedRegistrationId}
                      aria-label={'View ' + (registration.label || nameOf(registration.primary))}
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
          {duplicateRegistrationIds.has(selected.id) && (
            <p className="hint">
              Another registration uses this primary email. Verify the records with the church
              before deleting, linking, or transferring ownership.
            </p>
          )}
          <p>{Object.values(selected.registration.address).filter(Boolean).join(', ')}</p>
          {selected.registration.type === 'household' && (
            <p>
              <strong>Household interests</strong>{' '}
              <InterestChips items={selected.registration.interests} />
            </p>
          )}
          {selectedPeople.map((person, index) => (
            <div className="optional" key={index}>
              <strong>{nameOf(person)}</strong>
              <p>
                {[
                  person.relationship,
                  person.age,
                  person.email,
                  person.phone,
                  person.preference && 'Prefers ' + person.preference,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              <InterestChips items={person.interests} />
              {person.emergencyContact && (
                <p>
                  <strong>Emergency contact</strong> · {person.emergencyContact.name} ·{' '}
                  <a href={'tel:' + person.emergencyContact.phone.replace(/[^+\d]/g, '')}>
                    {person.emergencyContact.phone}
                  </a>
                  {person.emergencyContact.email && <> · {person.emergencyContact.email}</>}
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
