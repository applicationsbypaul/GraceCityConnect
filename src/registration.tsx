import { useEffect, useRef, useState } from 'react'
import type { FormEvent, MouseEvent } from 'react'
import { Brand, People } from './brand'
import { useMemberIdentity } from './memberSession'
import { loadMemberRegistrations } from './memberOperations'
import type {
  EmergencyContact,
  Interest,
  Person,
  Registration,
} from '../supabase/functions/_shared/model'
import { validate } from '../supabase/functions/_shared/validate'
import { configured, demo, submit, memberAccounts, readClaim } from './storage'
import type { RecordEntry } from './storage'
import { DetailsStep } from './registration/DetailsStep'
import { MembersStep, blankPerson } from './registration/MembersStep'
import { InterestsStep } from './registration/InterestsStep'
import { EmergencyContactStep, blankContact } from './registration/EmergencyContactStep'
import { ReviewStep } from './registration/ReviewStep'
import { Verification } from './registration/Verification'
import { registrationSteps } from './registration/steps'
import { validateStep } from './registration/validateStep'
import type { DraftPerson, RegistrationStep } from './registration/steps'

function hasContactDetails(contact: EmergencyContact | undefined): contact is EmergencyContact {
  return Boolean(contact && (contact.name.trim() || contact.phone.trim() || contact.email.trim()))
}

export function RegistrationForm({
  type,
  initial,
  onSaved,
}: {
  type: Registration['type']
  initial?: RecordEntry
  onSaved?: () => void
}) {
  const identity = useMemberIdentity()
  const household = type === 'household'
  const steps = registrationSteps(type)
  const [step, setStep] = useState<RegistrationStep>('details')
  const stepIndex = steps.findIndex(({ id }) => id === step)
  const currentStep = steps[stepIndex]
  const previousStep = steps[stepIndex - 1]
  const nextStep = steps[stepIndex + 1]
  const isReview = step === 'review'
  const [shareContact, setShareContact] = useState(!initial)
  const [sharedContact, setSharedContact] = useState(blankContact)
  const [contacts, setContacts] = useState<Record<string, EmergencyContact>>(() => {
    const result: Record<string, EmergencyContact> = {}
    if (initial) {
      ;[initial.registration.primary, ...initial.registration.members].forEach((p, i) => {
        if (p.emergencyContact) {
          result[i === 0 ? 'primary' : String(i)] = p.emergencyContact
        }
      })
    }
    return result
  })
  const [primaryDraft, setPrimary] = useState(() =>
    initial
      ? { ...initial.registration.primary, relationship: household ? 'Primary' : '' }
      : blankPerson(household ? 'Primary' : ''),
  )
  const primary = identity ? { ...primaryDraft, email: identity.email } : primaryDraft
  const [memberDrafts, setMemberDrafts] = useState<DraftPerson[]>(
    () => initial?.registration.members.map((person, i) => ({ id: String(i + 1), person })) ?? [],
  )
  const [address, setAddress] = useState(
    initial?.registration.address ?? { line1: '', line2: '', city: '', state: '', zip: '' },
  )
  const [interests, setInterests] = useState<Interest[]>(initial?.registration.interests ?? [])
  const [label, setLabel] = useState(initial?.registration.label ?? '')
  const [consent, setConsent] = useState(false)
  const [guardian, setGuardian] = useState(false)
  const [token, setToken] = useState('')
  const [error, setError] = useState('')
  const [verificationAttempt, setVerificationAttempt] = useState(0)
  const [requestId, setRequestId] = useState(() => crypto.randomUUID())
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isComplete, setIsComplete] = useState(false)
  const [isLinked, setIsLinked] = useState(false)
  const [accountRegistrationCheck, setAccountRegistrationCheck] = useState<{
    email: string
    hasRegistration: boolean
    error: string
  }>()
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (!identity || initial) {
      return
    }
    const email = identity.email
    let active = true
    void loadMemberRegistrations()
      .then((rows) => {
        if (active) {
          setAccountRegistrationCheck({ email, hasRegistration: rows.length > 0, error: '' })
        }
      })
      .catch(() => {
        if (active) {
          setAccountRegistrationCheck({
            email,
            hasRegistration: false,
            error: 'Could not check your existing registration. Open My household and try again.',
          })
        }
      })
    return () => {
      active = false
    }
  }, [identity?.email, initial?.id])
  function updateMember(id: string, person: Person) {
    setMemberDrafts((rows) => rows.map((row) => (row.id === id ? { id, person } : row)))
  }
  function handleShareContactChange(shouldShare: boolean) {
    if (shouldShare && !hasContactDetails(sharedContact)) {
      const existingContact = [
        contacts.primary,
        ...memberDrafts.map(({ id }) => contacts[id]),
      ].find(hasContactDetails)
      setSharedContact(existingContact ? { ...existingContact } : { ...blankContact })
    }
    if (!shouldShare) {
      setContacts((previous) => {
        const next = { ...previous }
        for (const id of ['primary', ...memberDrafts.map((member) => member.id)]) {
          if (!hasContactDetails(next[id])) {
            next[id] = { ...sharedContact }
          }
        }
        return next
      })
    }
    setShareContact(shouldShare)
  }
  const minors = memberDrafts.some(({ person }) => person.age === 'minor')
  const people = [{ id: 'primary', person: primary }, ...memberDrafts]
  const getEmergencyContact = (id: string) =>
    household && shareContact ? sharedContact : contacts[id]
  const withEmergencyContact = (id: string, p: Person): Person =>
    isReview || step === 'emergencyContact'
      ? { ...p, emergencyContact: getEmergencyContact(id) }
      : p
  const registration: Registration = {
    type,
    primary: withEmergencyContact('primary', primary),
    address,
    label,
    interests,
    members: memberDrafts.map(({ id, person }) => withEmergencyContact(id, person)),
    consent,
    guardian: minors && guardian,
  }
  function goToStep(next: RegistrationStep) {
    setStep(next)
    setError('')
    setToken('')
  }
  function editStep(next: RegistrationStep) {
    goToStep(next)
    setRequestId(crypto.randomUUID())
  }
  useEffect(() => {
    headingRef.current?.focus()
    window.scrollTo(0, 0)
  }, [step, isComplete])
  async function handleNext(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSubmitting) {
      return
    }
    setError('')
    try {
      if (nextStep) {
        validateStep(registration, step)
        return goToStep(nextStep.id)
      }
      const clean = validate(registration)
      setIsSubmitting(true)
      const result = await submit(clean, requestId, token, initial?.id)
      setIsLinked(result.linked)
      setIsComplete(true)
    } catch (err) {
      if (isReview) {
        setVerificationAttempt((v) => v + 1)
        setToken('')
      }
      setError(err instanceof Error ? err.message : 'Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }
  function handleReturnToHousehold(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault()
    onSaved?.()
  }

  function getSubmitButtonLabel() {
    if (isSubmitting) {
      return 'Submitting…'
    }
    if (isReview) {
      return initial ? 'Save changes' : 'Submit registration'
    }
    return nextStep?.id === 'review' ? 'Review registration →' : 'Next →'
  }

  if (identity && !initial && !isComplete) {
    const hasCheckedAccount = accountRegistrationCheck?.email === identity.email
    if (
      !hasCheckedAccount ||
      accountRegistrationCheck.hasRegistration ||
      accountRegistrationCheck.error
    ) {
      return (
        <>
          <Brand />
          <section className="panel">
            <h1>
              {!hasCheckedAccount
                ? 'Checking your registration'
                : accountRegistrationCheck.hasRegistration
                  ? 'You already have a registration'
                  : 'Registration unavailable'}
            </h1>
            {hasCheckedAccount && (
              <>
                <p>
                  {accountRegistrationCheck.error ||
                    'Use Update all to change your information. For an individual registration, choose Add household members to include your family.'}
                </p>
                <a href="#member" className="button primary">
                  Open My household
                </a>
              </>
            )}
          </section>
        </>
      )
    }
  }

  return (
    <>
      <Brand />
      {isComplete ? (
        <section className="panel success">
          <div className="checkmark" aria-hidden="true">
            ✓
          </div>
          <h1 ref={headingRef} tabIndex={-1}>
            {initial ? 'Information updated' : 'Registration received'}
          </h1>
          <p>Thank you for helping keep our Grace City church family connected.</p>
          {!initial && isLinked && (
            <>
              <p>Your registration is linked to your signed-in account.</p>
              <a href="#member" className="button primary">
                View my household
              </a>
            </>
          )}
          {!initial && !isLinked && memberAccounts && readClaim() && (
            <>
              <p>
                Create an optional account to manage your information and household. Verify the
                primary contact’s email within 24 hours, using this browser tab.
              </p>
              <a href="#member" className="button primary">
                Create an account
              </a>
            </>
          )}
          {!initial && !isLinked && memberAccounts && !readClaim() && (
            <p>
              Contact the church office for help linking an account. An email address is needed to
              manage your information online.
            </p>
          )}
          {initial && (
            <button type="button" className="primary" onClick={onSaved}>
              Back to my household
            </button>
          )}
          <a href="#" className="button outline">
            Back to welcome
          </a>
        </section>
      ) : (
        <section className="panel">
          <ol className="steps" aria-label="Registration progress">
            {steps.map(({ id, label }, i) => (
              <li
                key={id}
                data-status={i <= stepIndex ? 'reached' : undefined}
                aria-current={id === step ? 'step' : undefined}
              >
                <span>{i < stepIndex ? '✓' : i + 1}</span>
                {label}
              </li>
            ))}
          </ol>
          <div className="section-title">
            <People household={household} />
            <div>
              <h1 ref={headingRef} tabIndex={-1}>
                {currentStep.title ?? currentStep.label}
              </h1>
              <p>{currentStep.description}</p>
            </div>
          </div>
          <form onSubmit={handleNext}>
            {step === 'details' && (
              <DetailsStep
                accountEmail={identity?.email}
                household={household}
                primary={primary}
                setPrimary={setPrimary}
                label={label}
                setLabel={setLabel}
                address={address}
                setAddress={setAddress}
              />
            )}
            {step === 'members' && (
              <MembersStep
                primary={primary}
                members={memberDrafts}
                updateMember={updateMember}
                addMember={() =>
                  setMemberDrafts((rows) => [
                    ...rows,
                    { id: crypto.randomUUID(), person: blankPerson() },
                  ])
                }
                removeMember={(id) =>
                  setMemberDrafts((rows) => rows.filter((row) => row.id !== id))
                }
              />
            )}
            {step === 'interests' && (
              <InterestsStep
                household={household}
                primary={primary}
                people={people}
                interests={interests}
                setInterests={setInterests}
                updatePerson={(id, person) =>
                  id === 'primary' ? setPrimary(person) : updateMember(id, person)
                }
              />
            )}
            {step === 'emergencyContact' && (
              <EmergencyContactStep
                household={household}
                people={people}
                shareContact={shareContact}
                setShareContact={handleShareContactChange}
                sharedContact={sharedContact}
                setSharedContact={setSharedContact}
                contacts={contacts}
                setContact={(id, contact) =>
                  setContacts((previous) => ({ ...previous, [id]: contact }))
                }
              />
            )}
            {isReview && (
              <ReviewStep
                registration={registration}
                members={memberDrafts}
                people={people}
                shareContact={shareContact}
                contactFor={getEmergencyContact}
                minors={minors}
                setConsent={setConsent}
                setGuardian={setGuardian}
                busy={isSubmitting}
                edit={editStep}
                verification={
                  !demo && configured && <Verification key={verificationAttempt} set={setToken} />
                }
              />
            )}
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <div className="actions">
              {!previousStep ? (
                <a
                  href={initial ? '#member' : '#'}
                  className="button outline"
                  onClick={initial ? handleReturnToHousehold : undefined}
                >
                  ← Back
                </a>
              ) : (
                <button
                  type="button"
                  className="outline"
                  disabled={isSubmitting}
                  onClick={() => editStep(previousStep.id)}
                >
                  ← Back
                </button>
              )}
              <button
                className="primary"
                disabled={isSubmitting || (isReview && !demo && (!configured || !token))}
              >
                {getSubmitButtonLabel()}
              </button>
            </div>
          </form>
        </section>
      )}
    </>
  )
}
