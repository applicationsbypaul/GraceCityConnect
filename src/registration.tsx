import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Brand, People } from './brand'
import type {
  EmergencyContact,
  Interest,
  Person,
  Registration,
} from '../supabase/functions/_shared/model'
import { validate } from '../supabase/functions/_shared/validate'
import { configured, demo, submit } from './storage'
import { DetailsStep } from './registration/DetailsStep'
import { MembersStep, blankPerson } from './registration/MembersStep'
import { InterestsStep } from './registration/InterestsStep'
import { EmergencyContactStep, blankContact } from './registration/EmergencyContactStep'
import { ReviewStep } from './registration/ReviewStep'
import { Verification } from './registration/Verification'
import { registrationSteps } from './registration/steps'
import type { DraftPerson, RegistrationStep } from './registration/steps'

export function RegistrationForm({ type }: { type: Registration['type'] }) {
  const household = type === 'household'
  const steps = registrationSteps(type)
  const [step, setStep] = useState<RegistrationStep>('details')
  const stepIndex = steps.findIndex(({ id }) => id === step)
  const currentStep = steps[stepIndex]
  const previousStep = steps[stepIndex - 1]
  const nextStep = steps[stepIndex + 1]
  const isReview = step === 'review'
  const [shareContact, setShareContact] = useState(true)
  const [sharedContact, setSharedContact] = useState(blankContact)
  const [contacts, setContacts] = useState<Record<string, EmergencyContact>>({})
  const [primary, setPrimary] = useState(() => blankPerson(household ? 'Primary' : ''))
  const [drafts, setDrafts] = useState<DraftPerson[]>([])
  const [address, setAddress] = useState({ line1: '', line2: '', city: '', state: '', zip: '' })
  const [interests, setInterests] = useState<Interest[]>([])
  const [label, setLabel] = useState('')
  const [consent, setConsent] = useState(false)
  const [guardian, setGuardian] = useState(false)
  const [token, setToken] = useState('')
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [requestId, setRequestId] = useState(() => crypto.randomUUID())
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  function updateMember(id: string, person: Person) {
    setDrafts((rows) => rows.map((row) => (row.id === id ? { id, person } : row)))
  }
  const minors = drafts.some(({ person }) => person.age === 'minor')
  const people = [{ id: 'primary', person: primary }, ...drafts]
  const contactFor = (id: string) => (household && shareContact ? sharedContact : contacts[id])
  const withContact = (id: string, p: Person): Person =>
    isReview || step === 'emergencyContact' ? { ...p, emergencyContact: contactFor(id) } : p
  const registration: Registration = {
    type,
    primary: withContact('primary', primary),
    address,
    label,
    interests,
    members: drafts.map(({ id, person }) => withContact(id, person)),
    consent,
    guardian: minors && guardian,
  }
  function go(next: RegistrationStep) {
    setStep(next)
    setError('')
    setToken('')
  }
  function edit(next: RegistrationStep) {
    go(next)
    setRequestId(crypto.randomUUID())
  }
  useEffect(() => {
    heading.current?.focus()
    window.scrollTo(0, 0)
  }, [step, done])
  async function next(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setError('')
    try {
      if (nextStep) {
        validate({
          ...registration,
          consent: true,
          guardian: minors,
          members: step === 'details' ? [] : registration.members,
        })
        return go(nextStep.id)
      }
      const clean = validate(registration)
      setBusy(true)
      await submit(clean, requestId, token)
      setDone(true)
    } catch (err) {
      if (isReview) {
        setAttempt((v) => v + 1)
        setToken('')
      }
      setError(err instanceof Error ? err.message : 'Please try again.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <Brand />
      {done ? (
        <section className="panel success">
          <div className="checkmark" aria-hidden="true">
            ✓
          </div>
          <h1 ref={heading} tabIndex={-1}>
            Registration received
          </h1>
          <p>Thank you for helping keep our Grace City church family connected.</p>
          <a href="#" className="button primary">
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
              <h1 ref={heading} tabIndex={-1}>
                {currentStep.title ?? currentStep.label}
              </h1>
              <p>{currentStep.description}</p>
            </div>
          </div>
          <form onSubmit={next}>
            {step === 'details' && (
              <DetailsStep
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
                members={drafts}
                updateMember={updateMember}
                addMember={() =>
                  setDrafts((rows) => [...rows, { id: crypto.randomUUID(), person: blankPerson() }])
                }
                removeMember={(id) => setDrafts((rows) => rows.filter((row) => row.id !== id))}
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
                setShareContact={setShareContact}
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
                members={drafts}
                people={people}
                shareContact={shareContact}
                contactFor={contactFor}
                minors={minors}
                setConsent={setConsent}
                setGuardian={setGuardian}
                busy={busy}
                edit={edit}
                verification={!demo && configured && <Verification key={attempt} set={setToken} />}
              />
            )}
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <div className="actions">
              {!previousStep ? (
                <a href="#" className="button outline">
                  ← Back
                </a>
              ) : (
                <button
                  type="button"
                  className="outline"
                  disabled={busy}
                  onClick={() => edit(previousStep.id)}
                >
                  ← Back
                </button>
              )}
              <button
                className="primary"
                disabled={busy || (isReview && !demo && (!configured || !token))}
              >
                {busy
                  ? 'Submitting…'
                  : isReview
                    ? 'Submit registration'
                    : nextStep?.id === 'review'
                      ? 'Review registration →'
                      : 'Next →'}
              </button>
            </div>
          </form>
        </section>
      )}
    </>
  )
}
