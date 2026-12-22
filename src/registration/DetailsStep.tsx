import type { Address, Person } from '../../supabase/functions/_shared/model'
import { AddressSuggestions } from './AddressSuggestions'
import { Field, PersonFields } from './fields'
import { PrivacyNotice } from '../PrivacyNotice'

const addressFields = [
  ['line1', 'Street address', 160],
  ['line2', 'Apartment or suite', 160],
  ['city', 'City', 80],
  ['state', 'State', 40],
  ['zip', 'ZIP code', 20],
] as const

export function DetailsStep({
  accountEmail,
  household,
  primary,
  setPrimary,
  label,
  setLabel,
  address,
  setAddress,
}: {
  accountEmail?: string
  household: boolean
  primary: Person
  setPrimary: (person: Person) => void
  label: string
  setLabel: (label: string) => void
  address: Address
  setAddress: (address: Address) => void
}) {
  return (
    <>
      <h2 className="section-label">{household ? 'Primary contact' : 'Your contact details'}</h2>
      <p className="hint">Enter an email address or mobile phone number.</p>
      <PersonFields person={primary} set={setPrimary} primary accountEmail={accountEmail} />
      {household && <Field label="Household name (optional)" value={label} set={setLabel} />}
      <details className="optional">
        <summary>
          Mailing address <span className="hint">(optional)</span>
        </summary>
        <AddressSuggestions onSelect={setAddress} />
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
      <PrivacyNotice inline />
    </>
  )
}
