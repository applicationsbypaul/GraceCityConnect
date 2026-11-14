import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Brand, People } from './brand'
import {
  categories,
  categoryName,
  nameOf,
  relationships,
} from '../supabase/functions/_shared/model'
import type {
  EmergencyContact,
  Interest,
  Person,
  Registration,
} from '../supabase/functions/_shared/model'
import { validate } from '../supabase/functions/_shared/validate'
import { configured, demo, privacyEmail, retentionDays, siteKey, submit } from './storage'

const blank = (relationship = ''): Person => ({
  first: '',
  last: '',
  email: '',
  phone: '',
  preference: '',
  age: 'adult',
  relationship,
  interests: [],
})
const blankContact: EmergencyContact = { name: '', phone: '', email: '' }
const contactFields = [
  ['name', 'Name', 'text', 160],
  ['phone', 'Phone', 'tel', 30],
  ['email', 'Email (optional)', 'email', 254],
] as const
function EmergencyFields({
  title,
  contact,
  set,
}: {
  title: string
  contact: EmergencyContact
  set: (v: EmergencyContact) => void
}) {
  return (
    <fieldset className="member-card">
      <legend>{title}</legend>
      <div className="fields">
        {contactFields.map(([key, label, type, max]) => (
          <Field
            key={key}
            label={label}
            type={type}
            max={max}
            value={contact[key]}
            set={(v) => set({ ...contact, [key]: v })}
          />
        ))}
      </div>
    </fieldset>
  )
}
const addressFields = [
  ['line1', 'Street address', 160],
  ['line2', 'Apartment or suite', 160],
  ['city', 'City', 80],
  ['state', 'State', 40],
  ['zip', 'ZIP code', 20],
] as const
export function Privacy({ inline = false }: { inline?: boolean }) {
  return (
    <section className={inline ? 'privacy-block' : 'panel'}>
      <h2>Privacy notice</h2>
      <p>
        Grace City Church uses this information to maintain church contact records and understand
        optional ministry interests. Emergency contact details help us reach someone you designate
        if an emergency happens at church. Please share their details with their permission. Only
        approved church administrators can access submissions.
      </p>
      <p>
        {retentionDays
          ? `Records are kept for up to ${retentionDays} days.`
          : 'Ask the church office about record retention.'}{' '}
        For corrections or removal,{' '}
        {privacyEmail ? (
          <a href={'mailto:' + privacyEmail}>email the church office</a>
        ) : (
          'contact the Grace City Church office'
        )}
        .
      </p>
    </section>
  )
}
function Field({
  label,
  value,
  set,
  required,
  max = 100,
  type = 'text',
}: {
  label: string
  value: string
  set: (v: string) => void
  required?: boolean
  max?: number
  type?: string
}) {
  return (
    <label className="field">
      {label}
      {required && <b className="required"> *</b>}
      <input
        required={required}
        maxLength={max}
        type={type}
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  )
}
function PersonFields({
  p,
  set,
  primary = false,
}: {
  p: Person
  set: (p: Person) => void
  primary?: boolean
}) {
  return (
    <>
      <div className="fields">
        <Field
          label="First name"
          required
          max={80}
          value={p.first}
          set={(first) => set({ ...p, first })}
        />
        <Field
          label="Last name"
          required
          max={80}
          value={p.last}
          set={(last) => set({ ...p, last })}
        />
      </div>
      {!primary && (
        <div className="fields">
          <label className="field">
            Relationship *
            <select
              required
              value={p.relationship}
              onChange={(e) => set({ ...p, relationship: e.target.value })}
            >
              <option value="">Select relationship</option>
              {relationships.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
          <label className="field">
            Age group
            <select
              value={p.age}
              onChange={(e) =>
                set({
                  ...p,
                  age: e.target.value as Person['age'],
                  ...(e.target.value === 'minor' ? { email: '', phone: '', preference: '' } : {}),
                })
              }
            >
              <option value="adult">Adult</option>
              <option value="minor">Minor (under 18)</option>
            </select>
          </label>
        </div>
      )}
      {p.age === 'adult' ? (
        <div className="fields">
          <Field
            label="Email"
            type="email"
            max={254}
            value={p.email}
            set={(email) => set({ ...p, email })}
          />
          <Field
            label="Mobile phone"
            type="tel"
            max={30}
            value={p.phone}
            set={(phone) => set({ ...p, phone })}
          />
        </div>
      ) : (
        <p className="hint">The primary contact provides this information on the child's behalf.</p>
      )}
      {primary && (
        <label className="field">
          Preferred contact method
          <select value={p.preference} onChange={(e) => set({ ...p, preference: e.target.value })}>
            <option value="">No preference</option>
            <option value="email">Email</option>
            <option value="phone">Phone</option>
          </select>
        </label>
      )}
    </>
  )
}
export function Chips({ items }: { items: Interest[] }) {
  return items.length ? (
    <span className="chips">
      {items.map((i) => (
        <span key={i.slug}>
          {categoryName(i.slug)}
          {i.text && ' · ' + i.text}
        </span>
      ))}
    </span>
  ) : (
    <span className="hint">None selected</span>
  )
}
function Picker({
  label,
  items,
  set,
}: {
  label: string
  items: Interest[]
  set: (v: Interest[]) => void
}) {
  const other = items.find((i) => i.slug === 'other')
  return (
    <fieldset className="picker">
      <legend className="sr-only">{label}</legend>
      <div className="tiles">
        {categories.map(([slug, title]) => (
          <label key={slug}>
            <input
              type="checkbox"
              checked={items.some((i) => i.slug === slug)}
              onChange={(e) =>
                set(
                  e.target.checked
                    ? [...items, { slug, text: '' }]
                    : items.filter((i) => i.slug !== slug),
                )
              }
            />
            {title}
          </label>
        ))}
      </div>
      {other && (
        <Field
          label="Other interest (optional)"
          value={other.text}
          max={120}
          set={(text) => set(items.map((i) => (i.slug === 'other' ? { ...i, text } : i)))}
        />
      )}
    </fieldset>
  )
}
type Widget = {
  render: (el: HTMLElement, options: Record<string, unknown>) => string
  remove: (id: string) => void
}
let loader: Promise<Widget> | undefined
function Verification({ set }: { set: (v: string) => void }) {
  const node = useRef<HTMLDivElement>(null)
  const [failed, fail] = useState(false)
  useEffect(() => {
    let active = true
    let cleanup: (() => void) | undefined
    loader ??= new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      script.async = true
      script.onload = () => {
        const widget = (window as Window & { turnstile?: Widget }).turnstile
        widget ? resolve(widget) : reject()
      }
      script.onerror = reject
      document.head.append(script)
    })
    void loader
      .then((widget) => {
        if (!active || !node.current) return
        const id = widget.render(node.current, {
          sitekey: siteKey,
          action: 'registration',
          size: 'flexible',
          callback: set,
          'expired-callback': () => set(''),
          'error-callback': () => set(''),
        })
        cleanup = () => widget.remove(id)
      })
      .catch(() => {
        if (active) fail(true)
      })
    return () => {
      active = false
      cleanup?.()
    }
  }, [set])
  return (
    <div className="verification">
      <div ref={node} />
      {failed && <p role="alert">Verification could not load. Refresh the page and try again.</p>}
    </div>
  )
}

export function RegistrationForm({ type }: { type: Registration['type'] }) {
  const household = type === 'household'
  const steps = household
    ? ['Household', 'Family Members', 'Ministry Interests', 'Emergency Contact', 'Review']
    : ['Your Information', 'Ministry Interests', 'Emergency Contact', 'Review']
  const review = steps.length - 1
  const emergencyStep = review - 1
  const interestStep = emergencyStep - 1
  const [shareContact, setShareContact] = useState(true)
  const [sharedContact, setSharedContact] = useState(blankContact)
  const [contacts, setContacts] = useState<Record<string, EmergencyContact>>({})
  const [step, setStep] = useState(0)
  const [primary, setPrimary] = useState(() => blank(household ? 'Primary' : ''))
  const [drafts, setDrafts] = useState<{ id: string; p: Person }[]>([])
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
  const update = (id: string, p: Person) =>
    setDrafts((rows) => rows.map((row) => (row.id === id ? { id, p } : row)))
  const minors = drafts.some((row) => row.p.age === 'minor')
  const people = [{ id: 'primary', p: primary }, ...drafts]
  const contactFor = (id: string) => (household && shareContact ? sharedContact : contacts[id])
  const withContact = (id: string, p: Person): Person =>
    step < emergencyStep ? p : { ...p, emergencyContact: contactFor(id) }
  const registration = {
    type,
    primary: withContact('primary', primary),
    address,
    label,
    interests,
    members: drafts.map(({ id, p }) => withContact(id, p)),
    consent,
    guardian: minors && guardian,
  }
  function go(next: number) {
    setStep(next)
    setError('')
    setToken('')
  }
  function edit(next: number) {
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
      if (step < review) {
        validate({
          ...registration,
          consent: true,
          guardian: minors,
          members: step === 0 ? [] : registration.members,
        })
        return go(step + 1)
      }
      const clean = validate(registration)
      setBusy(true)
      await submit(clean, requestId, token)
      setDone(true)
    } catch (err) {
      if (step === review) {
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
            {steps.map((title, i) => (
              <li
                key={title}
                data-status={i <= step ? 'reached' : undefined}
                aria-current={i === step ? 'step' : undefined}
              >
                <span>{i < step ? '✓' : i + 1}</span>
                {title}
              </li>
            ))}
          </ol>
          <div className="section-title">
            <People household={household} />
            <div>
              <h1 ref={heading} tabIndex={-1}>
                {step
                  ? steps[step]
                  : household
                    ? 'Household Registration'
                    : 'Individual Registration'}
              </h1>
              <p>
                {step === 0
                  ? 'An asterisk (*) marks a required field.'
                  : step === review
                    ? 'Check your details before you submit.'
                    : household && step === 1
                      ? 'Add anyone else in your household.'
                      : step === emergencyStep
                        ? 'Who should we call in an emergency at church?'
                        : 'What are you interested in at Grace City?'}
              </p>
            </div>
          </div>
          <form onSubmit={next}>
            {step === 0 && (
              <>
                <h2 className="section-label">
                  {household ? 'Primary contact' : 'Your contact details'}
                </h2>
                <p className="hint">Enter an email address or mobile phone number.</p>
                <PersonFields p={primary} set={setPrimary} primary />
                {household && (
                  <Field label="Household name (optional)" value={label} set={setLabel} />
                )}
                <details className="optional">
                  <summary>
                    Mailing address <span className="hint">(optional)</span>
                  </summary>
                  <div className="fields">
                    {addressFields.map(([key, title, max]) => (
                      <Field
                        key={key}
                        label={title}
                        max={max}
                        value={address[key]}
                        set={(v) => setAddress({ ...address, [key]: v })}
                      />
                    ))}
                  </div>
                </details>
                <Privacy inline />
              </>
            )}
            {household && step === 1 && (
              <>
                <div className="member-card">
                  <strong>{nameOf(primary)}</strong> <span className="hint">· Primary contact</span>
                </div>
                {drafts.map(({ id, p }, i) => (
                  <fieldset className="member-card" key={id}>
                    <legend>{nameOf(p) || `Member ${i + 2}`}</legend>
                    <button
                      type="button"
                      className="outline compact"
                      aria-label={'Remove ' + (nameOf(p) || `member ${i + 2}`)}
                      onClick={() => setDrafts((rows) => rows.filter((row) => row.id !== id))}
                    >
                      Remove
                    </button>
                    <PersonFields p={p} set={(v) => update(id, v)} />
                  </fieldset>
                ))}
                <button
                  type="button"
                  className="outline"
                  disabled={drafts.length >= 19}
                  onClick={() =>
                    setDrafts((rows) => [...rows, { id: crypto.randomUUID(), p: blank() }])
                  }
                >
                  ＋ Add another member
                </button>
              </>
            )}
            {step === interestStep && (
              <p className="hint">
                All selections are optional. Sharing an interest carries no commitment to volunteer.
              </p>
            )}
            {!household && step === interestStep && (
              <Picker
                label="Your ministry interests"
                items={primary.interests}
                set={(items) => setPrimary({ ...primary, interests: items })}
              />
            )}
            {household && step === interestStep && (
              <>
                <section className="member-card">
                  <h2>Household interests</h2>
                  <p>Choose activities your household is interested in together.</p>
                  <Picker label="Household interests" items={interests} set={setInterests} />
                </section>
                <h2 className="section-label">Individual interests</h2>
                {people.map(({ id, p }) => (
                  <details className="optional" key={id}>
                    <summary>
                      {nameOf(p)} <span className="hint">· {p.relationship}</span>
                      <Chips items={p.interests} />
                    </summary>
                    <Picker
                      label={nameOf(p) + ' interests'}
                      items={p.interests}
                      set={(items) =>
                        id === 'primary'
                          ? setPrimary({ ...p, interests: items })
                          : update(id, { ...p, interests: items })
                      }
                    />
                  </details>
                ))}
              </>
            )}
            {step === emergencyStep && (
              <>
                <p className="hint">
                  You can skip this step. If you add a contact, enter their name and phone number.
                </p>
                {household && (
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={shareContact}
                      onChange={(e) => setShareContact(e.target.checked)}
                    />
                    Use the same emergency contact for everyone
                  </label>
                )}
                {household && shareContact ? (
                  <EmergencyFields
                    title="Everyone in your household"
                    contact={sharedContact}
                    set={setSharedContact}
                  />
                ) : (
                  people.map(({ id, p }) => (
                    <EmergencyFields
                      key={id}
                      title={household ? nameOf(p) : 'Your emergency contact'}
                      contact={contacts[id] ?? blankContact}
                      set={(contact) => setContacts((previous) => ({ ...previous, [id]: contact }))}
                    />
                  ))
                )}
              </>
            )}
            {step === review && (
              <>
                <section className="member-card review">
                  <div>
                    <h2>{household ? 'Household details' : 'Your information'}</h2>
                    <button
                      type="button"
                      className="outline compact"
                      disabled={busy}
                      onClick={() => edit(0)}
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
                    {[
                      primary.email,
                      primary.phone,
                      primary.preference && 'Prefers ' + primary.preference,
                    ]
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
                          onClick={() => edit(1)}
                        >
                          Edit members
                        </button>
                      </div>
                      {drafts.length === 0 && <p>No additional household members.</p>}
                      {drafts.map(({ id, p }) => (
                        <p key={id}>
                          <strong>{nameOf(p)}</strong> ·{' '}
                          {[p.relationship, p.age, p.email, p.phone].filter(Boolean).join(' · ')}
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
                      onClick={() => edit(interestStep)}
                    >
                      Edit interests
                    </button>
                  </div>
                  {household ? (
                    <>
                      <p>
                        <strong>Household</strong> <Chips items={interests} />
                      </p>
                      {people.map(({ id, p }) => (
                        <p key={id}>
                          <strong>{nameOf(p)}</strong> <Chips items={p.interests} />
                        </p>
                      ))}
                    </>
                  ) : (
                    <p>
                      <Chips items={primary.interests} />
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
                      onClick={() => edit(emergencyStep)}
                    >
                      Edit contact
                    </button>
                  </div>
                  {(household && shareContact
                    ? [{ id: 'primary', label: 'Everyone in your household' }]
                    : people.map(({ id, p }) => ({ id, label: household ? nameOf(p) : '' }))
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
                          ? [contact.name, contact.phone, contact.email]
                              .filter((v) => v.trim())
                              .join(' · ')
                          : 'None provided'}
                      </p>
                    )
                  })}
                </section>
                <Privacy inline />
                <label className="check">
                  <input
                    type="checkbox"
                    required
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                  />
                  I consent to Grace City Church collecting and using this information as described
                  above.
                </label>
                {minors && (
                  <label className="check">
                    <input
                      type="checkbox"
                      required
                      checked={guardian}
                      onChange={(e) => setGuardian(e.target.checked)}
                    />
                    I am the parent or guardian of each minor listed, or have the parent or
                    guardian's permission to provide their information.
                  </label>
                )}
                {!demo && configured && <Verification key={attempt} set={setToken} />}
              </>
            )}
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <div className="actions">
              {step === 0 ? (
                <a href="#" className="button outline">
                  ← Back
                </a>
              ) : (
                <button
                  type="button"
                  className="outline"
                  disabled={busy}
                  onClick={() => edit(step - 1)}
                >
                  ← Back
                </button>
              )}
              <button
                className="primary"
                disabled={busy || (step === review && !demo && (!configured || !token))}
              >
                {busy
                  ? 'Submitting…'
                  : step === review
                    ? 'Submit registration'
                    : step + 1 === review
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
