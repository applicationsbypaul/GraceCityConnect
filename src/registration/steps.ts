import type { Person, Registration } from '../../supabase/functions/_shared/model'

export type DraftPerson = { id: string; person: Person }

const stepDescriptions = {
  details: 'An asterisk (*) marks a required field.',
  members: 'Add anyone else in your household.',
  interests: 'What are you interested in at Grace City?',
  emergencyContact: 'Who should we call in an emergency at church?',
  review: 'Check your details before you submit.',
}

export type RegistrationStep = keyof typeof stepDescriptions

export function registrationSteps(type: Registration['type']) {
  const household = type === 'household'
  const steps: { id: RegistrationStep; label: string; title?: string }[] = [
    {
      id: 'details',
      label: household ? 'Household' : 'Your Information',
      title: household ? 'Household Registration' : 'Individual Registration',
    },
  ]
  if (household) {
    steps.push({ id: 'members', label: 'Family Members' })
  }
  steps.push(
    { id: 'interests', label: 'Ministry Interests' },
    { id: 'emergencyContact', label: 'Emergency Contact' },
    { id: 'review', label: 'Review' },
  )
  return steps.map((step) => ({ ...step, description: stepDescriptions[step.id] }))
}
