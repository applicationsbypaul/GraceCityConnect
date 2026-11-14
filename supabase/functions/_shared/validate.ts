import { categories, relationships } from './model.ts'
import type { Interest, Person, Registration } from './model.ts'

export class InvalidRegistration extends Error {}
const fail = (message: string): never => { throw new InvalidRegistration(message) }
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return fail('Invalid registration.')
  return value as Record<string, unknown>
}
function field(value: unknown, max: number, label: string, required = false): string {
  if (typeof value !== 'string' || value.length > max || /[\u0000-\u001f\u007f]/.test(value)) return fail('Check the ' + label + ' field.')
  const clean = value.trim()
  if (required && !clean) return fail('Enter ' + label + '.')
  return clean
}
function interests(value: unknown): Interest[] {
  if (!Array.isArray(value) || value.length > categories.length) return fail('Check your ministry interests.')
  const selected = new Set<string>()
  return value.map(item => {
    const i = object(item)
    const slug = field(i.slug, 40, 'interest')
    const text = field(i.text, 120, 'other interest')
    if (!categories.some(([id]) => id === slug) || selected.has(slug) || (text && slug !== 'other')) return fail('Check your ministry interests.')
    selected.add(slug)
    return {slug, text}
  })
}
function person(value: unknown, role: 'individual' | 'primary' | 'member'): Person {
  const p = object(value)
  const first = field(p.first, 80, 'a first name', true)
  const last = field(p.last, 80, 'a last name', true)
  const email = field(p.email, 254, 'email')
  const phone = field(p.phone, 30, 'phone')
  const preference = field(p.preference, 10, 'contact preference')
  const relationship = field(p.relationship, 40, 'relationship')
  const age = p.age
  if (age !== 'adult' && age !== 'minor') return fail('Choose an age group.')
  if (role === 'member' ? !relationships.includes(relationship) : relationship !== (role === 'primary' ? 'Primary' : '')) return fail('Choose a valid relationship.')
  if (role !== 'member' && (age !== 'adult' || (!email && !phone))) return fail('An adult primary contact must provide email or phone.')
  if (age === 'minor' && (email || phone || preference)) return fail('Remove personal contact details for minors.')
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail('Enter a valid email address.')
  if (phone && (!/^\+?[\d ().-]+$/.test(phone) || !/^\d{7,15}$/.test(phone.replace(/\D/g, '')))) return fail('Enter a valid phone number.')
  if (preference && !(preference === 'email' && email || preference === 'phone' && phone)) return fail('Enter the contact detail that matches your preference.')
  return {first,last,email,phone,preference,relationship,age,interests:interests(p.interests)}
}
export function validate(value: unknown): Registration {
  const r = object(value)
  const type = r.type
  if (type !== 'individual' && type !== 'household') return fail('Choose a registration type.')
  if (r.consent !== true || typeof r.guardian !== 'boolean') return fail('Confirm consent before submitting.')
  if (!Array.isArray(r.members) || r.members.length > 19) return fail('A household can include up to 20 people.')
  const members = r.members.map(m => person(m, 'member'))
  if (members.some(m => m.age === 'minor') && !r.guardian) return fail('Confirm parent or guardian permission.')
  const primary = person(r.primary, type === 'household' ? 'primary' : 'individual')
  const label = field(r.label, 100, 'household name')
  const selected = interests(r.interests)
  if (type === 'individual' && (label || r.guardian || members.length || selected.length)) return fail('Check your individual registration.')
  const a = object(r.address)
  const address = {line1:field(a.line1,160,'street address'),line2:field(a.line2,160,'apartment'),city:field(a.city,80,'city'),state:field(a.state,40,'state'),zip:field(a.zip,20,'postal code')}
  return {type,primary,label,address,members,interests:selected,consent:true,guardian:r.guardian}
}
