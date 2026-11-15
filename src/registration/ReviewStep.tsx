import type { ReactNode } from 'react'
import { nameOf } from '../../supabase/functions/_shared/model'
import type { EmergencyContact, Registration } from '../../supabase/functions/_shared/model'
import { InterestChips } from '../InterestChips'
import { PrivacyNotice } from '../PrivacyNotice'
import type { DraftPerson, RegistrationStep } from './steps'

export function ReviewStep({
  registration,
  members,
  people,
  shareContact,
  contactFor,
  minors,
  setConsent,
  setGuardian,
  busy,
  edit,
  verification,
}: {
  registration: Registration
  members: DraftPerson[]
  people: DraftPerson[]
  shareContact: boolean
  contactFor: (id: string) => EmergencyContact | undefined
  minors: boolean
  setConsent: (consent: boolean) => void
  setGuardian: (guardian: boolean) => void
  busy: boolean
  edit: (step: RegistrationStep) => void
  verification: ReactNode
}) {
  const { type, primary, label, address, interests, consent, guardian } = registration
  const household = type === 'household'
  return (
    <>
      <section className="member-card review">
        <div>
          <h2>{household ? 'Household details' : 'Your information'}</h2>
          <button
            type="button"
            className="outline compact"
            disabled={busy}
            onClick={() => edit('details')}
          >
            Edit details
          </button>
        </div>
        {label && (
          <p>
            <strong>{label}</strong>
          </p>
        )}
        <p>
          <strong>{nameOf(primary)}</strong>
          {household && ' · Primary contact'}
        </p>
        <p>
          {[primary.email, primary.phone, primary.preference && 'Prefers ' + primary.preference]
            .filter(Boolean)
            .join(' · ')}
        </p>
        <p>{Object.values(address).filter(Boolean).join(', ')}</p>
      </section>
      {household && (
        <>
          <section className="member-card review">
            <div>
              <h2>Family members</h2>
              <button
                type="button"
                className="outline compact"
                disabled={busy}
                onClick={() => edit('members')}
              >
                Edit members
              </button>
            </div>
            {members.length === 0 && <p>No additional household members.</p>}
            {members.map(({ id, person }) => (
              <p key={id}>
                <strong>{nameOf(person)}</strong> ·{' '}
                {[person.relationship, person.age, person.email, person.phone]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            ))}
          </section>
        </>
      )}
      <section className="member-card review">
        <div>
          <h2>Ministry interests</h2>
          <button
            type="button"
            className="outline compact"
            disabled={busy}
            onClick={() => edit('interests')}
          >
            Edit interests
          </button>
        </div>
        {household ? (
          <>
            <p>
              <strong>Household</strong> <InterestChips items={interests} />
            </p>
            {people.map(({ id, person }) => (
              <p key={id}>
                <strong>{nameOf(person)}</strong> <InterestChips items={person.interests} />
              </p>
            ))}
          </>
        ) : (
          <p>
            <InterestChips items={primary.interests} />
          </p>
        )}
      </section>
      <section className="member-card review">
        <div>
          <h2>Emergency contact</h2>
          <button
            type="button"
            className="outline compact"
            disabled={busy}
            onClick={() => edit('emergencyContact')}
          >
            Edit contact
          </button>
        </div>
        {(household && shareContact
          ? [{ id: 'primary', label: 'Everyone in your household' }]
          : people.map(({ id, person }) => ({ id, label: household ? nameOf(person) : '' }))
        ).map(({ id, label }) => {
          const contact = contactFor(id)
          return (
            <p key={id}>
              {label && (
                <>
                  <strong>{label}</strong>
                  {' · '}
                </>
              )}
              {contact?.name.trim()
                ? [contact.name, contact.phone, contact.email].filter((v) => v.trim()).join(' · ')
                : 'None provided'}
            </p>
          )
        })}
      </section>
      <PrivacyNotice inline />
      <label className="check">
        <input
          type="checkbox"
          required
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
        />
        I consent to Grace City Church collecting and using this information as described above.
      </label>
      {minors && (
        <label className="check">
          <input
            type="checkbox"
            required
            checked={guardian}
            onChange={(e) => setGuardian(e.target.checked)}
          />
          I am the parent or guardian of each minor listed, or have the parent or guardian's
          permission to provide their information.
        </label>
      )}
      {verification}
    </>
  )
}
