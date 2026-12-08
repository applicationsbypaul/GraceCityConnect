import { nameOf } from '../../supabase/functions/_shared/model'
import type { EmergencyContact } from '../../supabase/functions/_shared/model'
import type { DraftPerson } from './steps'
import { Field } from './fields'

export const blankContact: EmergencyContact = { name: '', phone: '', email: '' }
const contactFields = [
  ['name', 'Name', 'text', 160],
  ['phone', 'Phone', 'tel', 30],
  ['email', 'Email (optional)', 'email', 254],
] as const
export function EmergencyContactFields({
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

export function EmergencyContactStep({
  household,
  people,
  shareContact,
  setShareContact,
  sharedContact,
  setSharedContact,
  contacts,
  setContact,
}: {
  household: boolean
  people: DraftPerson[]
  shareContact: boolean
  setShareContact: (share: boolean) => void
  sharedContact: EmergencyContact
  setSharedContact: (contact: EmergencyContact) => void
  contacts: Record<string, EmergencyContact>
  setContact: (id: string, contact: EmergencyContact) => void
}) {
  return (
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
        <EmergencyContactFields
          title="Everyone in your household"
          contact={sharedContact}
          set={setSharedContact}
        />
      ) : (
        people.map(({ id, person }) => (
          <EmergencyContactFields
            key={id}
            title={household ? nameOf(person) : 'Your emergency contact'}
            contact={contacts[id] ?? blankContact}
            set={(contact) => setContact(id, contact)}
          />
        ))
      )}
    </>
  )
}
