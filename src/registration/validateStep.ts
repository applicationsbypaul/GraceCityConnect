import type { Registration } from '../../supabase/functions/_shared/model.ts'
import { validate } from '../../supabase/functions/_shared/validate.ts'
import type { RegistrationStep } from './steps.ts'

export function validateStep(registration: Registration, step: RegistrationStep) {
  const beforeInterests = step === 'details' || step === 'members'
  const minors = registration.members.some((p) => p.age === 'minor')
  return validate({
    ...registration,
    consent: true,
    guardian: minors,
    interests: beforeInterests ? [] : registration.interests,
    primary: beforeInterests ? { ...registration.primary, interests: [] } : registration.primary,
    members:
      step === 'details'
        ? []
        : registration.members.map((p) => (beforeInterests ? { ...p, interests: [] } : p)),
  })
}
