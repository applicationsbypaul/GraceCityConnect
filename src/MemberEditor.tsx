import { useRef, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Brand } from './brand'
import { useMemberIdentity } from './memberSession'
import type { RecordEntry } from './storage'
import { configured, demo, submit } from './storage'
import { nameOf } from '../supabase/functions/_shared/model'
import { updatePerson } from './registration/updatePerson'
import { PersonFields } from './registration/fields'
import { MinistryInterestPicker } from './registration/InterestsStep'
import { EmergencyContactFields, blankContact } from './registration/EmergencyContactStep'
import { Verification } from './registration/Verification'
import { PrivacyNotice } from './PrivacyNotice'

export function MemberEditor({
  row,
  index,
  close,
  saved,
}: {
  row: RecordEntry
  index: number
  close: () => void
  saved: () => void
}) {
  const identity = useMemberIdentity()
  const originalPerson =
    index === 0 ? row.registration.primary : row.registration.members[index - 1]
  const [personDraft, setPerson] = useState(() => structuredClone(originalPerson))
  const person = index === 0 && identity ? { ...personDraft, email: identity.email } : personDraft
  const [consent, setConsent] = useState(false)
  const [guardian, setGuardian] = useState(false)
  const [token, setToken] = useState('')
  const [verificationAttempt, setVerificationAttempt] = useState(0)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    headingRef.current?.focus()
    window.scrollTo(0, 0)
  }, [])
  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSaving) {
      return
    }
    setError('')
    try {
      const clean = updatePerson(row.registration, index, person, consent, guardian)
      setIsSaving(true)
      await submit(clean, crypto.randomUUID(), token, row.id)
      saved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save. Please try again.')
      setVerificationAttempt((n) => n + 1)
      setToken('')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <>
      <Brand />
      <section className="panel">
        <h1 ref={headingRef} tabIndex={-1}>
          Update {originalPerson.first}
        </h1>
        <p>
          Update {nameOf(originalPerson)}’s details. Use Update all for the shared address,
          household interests, or adding and removing members.
        </p>
        <form onSubmit={handleSave}>
          <fieldset disabled={isSaving} className="person-editor-fields">
            <PersonFields
              person={person}
              set={setPerson}
              primary={index === 0}
              accountEmail={identity?.email}
            />
            {index > 0 && person.age === 'adult' && (
              <label className="field">
                Preferred contact method
                <select
                  value={person.preference}
                  onChange={(e) => setPerson({ ...person, preference: e.target.value })}
                >
                  <option value="">No preference</option>
                  <option value="email">Email</option>
                  <option value="phone">Phone</option>
                </select>
              </label>
            )}
            <h2>Ministry interests</h2>
            <MinistryInterestPicker
              label={nameOf(person) + ' ministry interests'}
              items={person.interests}
              set={(interests) => setPerson({ ...person, interests })}
            />
            <EmergencyContactFields
              title="Emergency contact"
              contact={person.emergencyContact ?? blankContact}
              set={(emergencyContact) => setPerson({ ...person, emergencyContact })}
            />
            <PrivacyNotice inline />
            <label className="check">
              <input
                type="checkbox"
                required
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />
              I consent to Grace City Church collecting and using this updated information as
              described above.
            </label>
            {person.age === 'minor' && (
              <label className="check">
                <input
                  type="checkbox"
                  required
                  checked={guardian}
                  onChange={(e) => setGuardian(e.target.checked)}
                />
                I am this child’s parent or guardian, or have the parent or guardian’s permission to
                provide this information.
              </label>
            )}
          </fieldset>
          {!demo && configured && <Verification key={verificationAttempt} set={setToken} />}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <div className="actions member-actions">
            <button type="button" className="outline" disabled={isSaving} onClick={close}>
              ← Cancel
            </button>
            <button className="primary" disabled={isSaving || (!demo && (!configured || !token))}>
              {isSaving ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </form>
      </section>
    </>
  )
}
