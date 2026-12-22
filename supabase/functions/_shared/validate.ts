import { categories, relationships } from './model.ts'
import type { EmergencyContact, Interest, Person, Registration } from './model.ts'

export class InvalidRegistration extends Error {}
const rejectRegistration = (message: string): never => {
  throw new InvalidRegistration(message)
}
function readObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return rejectRegistration('Invalid registration.')
  }
  return value as Record<string, unknown>
}
function readText(value: unknown, maxLength: number, label: string, required = false): string {
  if (
    typeof value !== 'string' ||
    value.length > maxLength ||
    /[\u0000-\u001f\u007f]/.test(value)
  ) {
    return rejectRegistration('Check the ' + label + ' field.')
  }
  const trimmedValue = value.trim()
  if (required && !trimmedValue) {
    return rejectRegistration('Enter ' + label + '.')
  }
  return trimmedValue
}
function readInterests(value: unknown): Interest[] {
  if (!Array.isArray(value) || value.length > categories.length) {
    return rejectRegistration('Check your ministry interests.')
  }
  const selectedSlugs = new Set<string>()
  return value.map((item) => {
    const interestData = readObject(item)
    const slug = readText(interestData.slug, 40, 'interest')
    const text = readText(interestData.text, 120, 'other interest', slug === 'other')
    if (
      !categories.some(([id]) => id === slug) ||
      selectedSlugs.has(slug) ||
      (text && slug !== 'other')
    ) {
      return rejectRegistration('Check your ministry interests.')
    }
    selectedSlugs.add(slug)
    return { slug, text }
  })
}
function isValidPhone(phone: string) {
  return /^\+?[\d ().-]+$/.test(phone) && /^\d{7,15}$/.test(phone.replace(/\D/g, ''))
}
function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}
function readEmergencyContact(value: unknown): EmergencyContact | undefined {
  if (value == null) {
    return undefined
  }
  const contact = readObject(value)
  const name = readText(contact.name, 160, 'emergency contact name')
  const phone = readText(contact.phone, 30, 'emergency contact phone')
  const email = readText(contact.email ?? '', 254, 'emergency contact email')
  if (!name && !phone && !email) {
    return undefined
  }
  if (!name || !isValidPhone(phone)) {
    return rejectRegistration(
      'Enter a name and valid phone number for each emergency contact you add.',
    )
  }
  if (email && !isValidEmail(email)) {
    return rejectRegistration('Enter a valid emergency contact email address.')
  }
  return { name, phone, email }
}
function readPerson(value: unknown, role: 'individual' | 'primary' | 'member'): Person {
  const personData = readObject(value)
  const first = readText(personData.first, 80, 'a first name', true)
  const last = readText(personData.last, 80, 'a last name', true)
  const email = readText(personData.email, 254, 'email')
  const phone = readText(personData.phone, 30, 'phone')
  const preference = readText(personData.preference, 10, 'contact preference')
  const relationship = readText(personData.relationship, 40, 'relationship')
  const age = personData.age
  if (age !== 'adult' && age !== 'minor') {
    return rejectRegistration('Choose an age group.')
  }
  if (
    role === 'member'
      ? !relationships.includes(relationship)
      : relationship !== (role === 'primary' ? 'Primary' : '')
  ) {
    return rejectRegistration('Choose a valid relationship.')
  }
  if (role !== 'member' && (age !== 'adult' || (!email && !phone))) {
    return rejectRegistration('An adult primary contact must provide email or phone.')
  }
  if (age === 'minor' && (email || phone || preference)) {
    return rejectRegistration('Remove personal contact details for minors.')
  }
  if (email && !isValidEmail(email)) {
    return rejectRegistration('Enter a valid email address.')
  }
  if (phone && !isValidPhone(phone)) {
    return rejectRegistration('Enter a valid phone number.')
  }
  if (preference && !((preference === 'email' && email) || (preference === 'phone' && phone))) {
    return rejectRegistration('Enter the contact detail that matches your preference.')
  }
  const contact = readEmergencyContact(personData.emergencyContact)
  return {
    first,
    last,
    email,
    phone,
    preference,
    relationship,
    age,
    interests: readInterests(personData.interests),
    ...(contact && { emergencyContact: contact }),
  }
}
export function validate(value: unknown): Registration {
  const registrationData = readObject(value)
  const type = registrationData.type
  if (type !== 'individual' && type !== 'household') {
    return rejectRegistration('Choose a registration type.')
  }
  if (registrationData.consent !== true || typeof registrationData.guardian !== 'boolean') {
    return rejectRegistration('Confirm consent before submitting.')
  }
  if (!Array.isArray(registrationData.members) || registrationData.members.length > 19) {
    return rejectRegistration('A household can include up to 20 people.')
  }
  const members = registrationData.members.map((m) => readPerson(m, 'member'))
  if (members.some((m) => m.age === 'minor') && !registrationData.guardian) {
    return rejectRegistration('Confirm parent or guardian permission.')
  }
  const primary = readPerson(
    registrationData.primary,
    type === 'household' ? 'primary' : 'individual',
  )
  const label = readText(registrationData.label, 100, 'household name')
  const selectedInterests = readInterests(registrationData.interests)
  if (
    type === 'individual' &&
    (label || registrationData.guardian || members.length || selectedInterests.length)
  ) {
    return rejectRegistration('Check your individual registration.')
  }
  const addressData = readObject(registrationData.address)
  const address = {
    line1: readText(addressData.line1, 160, 'street address'),
    line2: readText(addressData.line2, 160, 'apartment'),
    city: readText(addressData.city, 80, 'city'),
    state: readText(addressData.state, 40, 'state'),
    zip: readText(addressData.zip, 20, 'postal code'),
  }
  return {
    type,
    primary,
    label,
    address,
    members,
    interests: selectedInterests,
    consent: true,
    guardian: registrationData.guardian,
  }
}
