export const categories = [
  ['worship', 'Worship'],
  ['hospitality', 'Hospitality'],
  ['outreach', 'Outreach'],
  ['teaching', 'Teaching'],
  ['media-tech', 'Media / Tech'],
  ['service-events', 'Service / Events'],
  ['kids-youth', 'Kids / Youth'],
  ['other', 'Other'],
] as const
export const relationships = ['Spouse / partner', 'Child', 'Parent', 'Sibling', 'Other']
export type Interest = { slug: string; text: string }
export type EmergencyContact = { name: string; phone: string; email: string }
export type Person = {
  emergencyContact?: EmergencyContact
  first: string
  last: string
  email: string
  phone: string
  preference: string
  age: 'adult' | 'minor'
  relationship: string
  interests: Interest[]
}
export type Address = { line1: string; line2: string; city: string; state: string; zip: string }
export type Registration = {
  type: 'individual' | 'household'
  primary: Person
  label: string
  address: Address
  members: Person[]
  interests: Interest[]
  consent: boolean
  guardian: boolean
}
export const nameOf = (p: Person) => [p.first.trim(), p.last.trim()].filter(Boolean).join(' ')
export const categoryName = (slug: string) => categories.find(([id]) => id === slug)?.[1] ?? slug
