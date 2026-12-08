import type { Person, Registration } from '../../supabase/functions/_shared/model.ts'
import { validate } from '../../supabase/functions/_shared/validate.ts'

export function updatePerson(
  registration: Registration,
  index: number,
  person: Person,
  consent: boolean,
  guardian: boolean,
) {
  if (!Number.isInteger(index) || index < 0 || index > registration.members.length) {
    throw new Error('This person is no longer available. Reopen your household and try again.')
  }
  if (!consent) {
    throw new Error('Confirm consent before saving.')
  }
  if (person.age === 'minor' && !guardian) {
    throw new Error('Confirm parent or guardian permission.')
  }
  const draft = structuredClone(registration)
  if (index === 0) {
    draft.primary = person
  } else {
    draft.members[index - 1] = person
  }
  draft.consent = consent
  draft.guardian = draft.members.some((p) => p.age === 'minor')
  return validate(draft)
}
