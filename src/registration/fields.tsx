import { relationships } from '../../supabase/functions/_shared/model'
import type { Person } from '../../supabase/functions/_shared/model'

export function Field({
  label,
  value,
  set,
  required,
  max = 100,
  type = 'text',
  readOnly = false,
}: {
  label: string
  value: string
  set: (v: string) => void
  required?: boolean
  max?: number
  readOnly?: boolean
  type?: string
}) {
  return (
    <label className="field">
      {label}
      {required && <b className="required"> *</b>}
      <input
        readOnly={readOnly}
        required={required}
        maxLength={max}
        type={type}
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  )
}
export function PersonFields({
  person,
  set,
  primary = false,
  accountEmail,
}: {
  person: Person
  set: (person: Person) => void
  primary?: boolean
  accountEmail?: string
}) {
  return (
    <>
      <div className="fields">
        <Field
          label="First name"
          required
          max={80}
          value={person.first}
          set={(first) => set({ ...person, first })}
        />
        <Field
          label="Last name"
          required
          max={80}
          value={person.last}
          set={(last) => set({ ...person, last })}
        />
      </div>
      {!primary && (
        <div className="fields">
          <label className="field">
            Relationship *
            <select
              required
              value={person.relationship}
              onChange={(e) => set({ ...person, relationship: e.target.value })}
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
              value={person.age}
              onChange={(e) =>
                set({
                  ...person,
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
      {person.age === 'adult' ? (
        <div className="fields">
          <Field
            label="Email"
            type="email"
            max={254}
            value={primary && accountEmail ? accountEmail : person.email}
            readOnly={primary && Boolean(accountEmail)}
            set={(email) => set({ ...person, email })}
          />
          <Field
            label="Mobile phone"
            type="tel"
            max={30}
            value={person.phone}
            set={(phone) => set({ ...person, phone })}
          />
        </div>
      ) : (
        <p className="hint">The primary contact provides this information on the child's behalf.</p>
      )}
      {primary && accountEmail && <p className="hint">Uses your verified sign-in email.</p>}
      {primary && (
        <label className="field">
          Preferred contact method
          <select
            value={person.preference}
            onChange={(e) => set({ ...person, preference: e.target.value })}
          >
            <option value="">No preference</option>
            <option value="email">Email</option>
            <option value="phone">Phone</option>
          </select>
        </label>
      )}
    </>
  )
}
