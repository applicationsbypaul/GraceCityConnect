import { nameOf } from '../../supabase/functions/_shared/model'
import type { Person } from '../../supabase/functions/_shared/model'
import type { DraftPerson } from './steps'
import { PersonFields } from './fields'

export const blankPerson = (relationship = ''): Person => ({
  first: '',
  last: '',
  email: '',
  phone: '',
  preference: '',
  age: 'adult',
  relationship,
  interests: [],
})

export function MembersStep({
  primary,
  members,
  addMember,
  removeMember,
  updateMember,
}: {
  primary: Person
  members: DraftPerson[]
  addMember: () => void
  removeMember: (id: string) => void
  updateMember: (id: string, person: Person) => void
}) {
  return (
    <>
      <div className="member-card">
        <strong>{nameOf(primary)}</strong> <span className="hint">· Primary contact</span>
      </div>
      {members.map(({ id, person }, i) => (
        <fieldset className="member-card" key={id}>
          <legend>{nameOf(person) || `Member ${i + 2}`}</legend>
          <button
            type="button"
            className="outline compact"
            aria-label={'Remove ' + (nameOf(person) || `member ${i + 2}`)}
            onClick={() => removeMember(id)}
          >
            Remove
          </button>
          <PersonFields person={person} set={(v) => updateMember(id, v)} />
        </fieldset>
      ))}
      <button
        type="button"
        className="outline"
        disabled={members.length >= 19}
        onClick={() => addMember()}
      >
        ＋ Add another member
      </button>
    </>
  )
}
