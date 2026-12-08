import { categories, nameOf } from '../../supabase/functions/_shared/model'
import type { Interest, Person } from '../../supabase/functions/_shared/model'
import type { DraftPerson } from './steps'
import { Field } from './fields'
import { InterestChips } from '../InterestChips'

export function MinistryInterestPicker({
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
          label="Other interest"
          required
          value={other.text}
          max={120}
          set={(text) => set(items.map((i) => (i.slug === 'other' ? { ...i, text } : i)))}
        />
      )}
    </fieldset>
  )
}

export function InterestsStep({
  household,
  primary,
  people,
  interests,
  setInterests,
  updatePerson,
}: {
  household: boolean
  primary: Person
  people: DraftPerson[]
  interests: Interest[]
  setInterests: (items: Interest[]) => void
  updatePerson: (id: string, person: Person) => void
}) {
  return (
    <>
      <p className="hint">
        All selections are optional. If you select Other, describe your interest. Sharing an
        interest carries no commitment to volunteer.
      </p>
      {!household && (
        <MinistryInterestPicker
          label="Your ministry interests"
          items={primary.interests}
          set={(items) => updatePerson('primary', { ...primary, interests: items })}
        />
      )}
      {household && (
        <>
          <section className="member-card">
            <h2>Household interests</h2>
            <p>Choose activities your household is interested in together.</p>
            <MinistryInterestPicker
              label="Household interests"
              items={interests}
              set={setInterests}
            />
          </section>
          <h2 className="section-label">Individual interests</h2>
          {people.map(({ id, person }) => (
            <details className="optional" key={id}>
              <summary>
                {nameOf(person)} <span className="hint">· {person.relationship}</span>
                <InterestChips items={person.interests} />
              </summary>
              <MinistryInterestPicker
                label={nameOf(person) + ' interests'}
                items={person.interests}
                set={(items) => updatePerson(id, { ...person, interests: items })}
              />
            </details>
          ))}
        </>
      )}
    </>
  )
}
