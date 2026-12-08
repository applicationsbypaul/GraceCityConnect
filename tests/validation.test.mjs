import test from 'node:test'
import assert from 'node:assert/strict'
import { validate } from '../supabase/functions/_shared/validate.ts'
import { validateStep } from '../src/registration/validateStep.ts'
import { updatePerson } from '../src/registration/updatePerson.ts'

const pick = (slug) => [{ slug, text: '' }]
const primary = {
  first: 'Jordan',
  last: 'Example',
  email: 'jordan@example.invalid',
  phone: '',
  preference: 'email',
  age: 'adult',
  relationship: 'Primary',
  interests: pick('outreach'),
}
const person = (first, relationship, slug, age = 'adult') => ({
  ...primary,
  first,
  relationship,
  age,
  email: '',
  preference: '',
  interests: pick(slug),
})
const base = {
  type: 'household',
  primary,
  label: '',
  address: { line1: '', line2: '', city: '', state: '', zip: '' },
  members: [
    person('Casey', 'Spouse / partner', 'worship'),
    person('Jamie', 'Child', 'kids-youth', 'minor'),
    person('Riley', 'Sibling', 'teaching'),
  ],
  interests: pick('hospitality'),
  consent: true,
  guardian: true,
}

test('Other requires a description for primary, household, and member interests', () => {
  for (const text of ['', '   ']) {
    const other = [{ slug: 'other', text }]
    for (const value of [
      { ...base, primary: { ...primary, interests: other } },
      { ...base, interests: other },
      { ...base, members: [{ ...base.members[0], interests: other }] },
    ]) {
      assert.throws(() => validate(value), /Enter other interest/)
    }
  }
  const other = [{ slug: 'other', text: '  Community garden  ' }]
  const result = validate({
    ...base,
    primary: { ...primary, interests: other },
    interests: other,
    members: [{ ...base.members[0], interests: other }],
  })
  for (const items of [result.primary.interests, result.interests, result.members[0].interests]) {
    assert.deepEqual(items, [{ slug: 'other', text: 'Community garden' }])
  }
})

test('editing one person preserves the household and other members without mutating the original', () => {
  const original = validate(base)
  const snapshot = structuredClone(original)
  const changed = {
    ...original.members[0],
    first: 'Updated',
    interests: [{ slug: 'other', text: 'Community garden' }],
  }
  const result = updatePerson(original, 1, changed, true, false)
  assert.deepEqual(original, snapshot)
  assert.deepEqual(result.members[0], changed)
  assert.deepEqual(result.members.slice(1), original.members.slice(1))
  assert.deepEqual(result.primary, original.primary)
  for (const key of ['label', 'type', 'address', 'interests', 'guardian']) {
    assert.deepEqual(result[key], original[key])
  }
  const primaryEdit = updatePerson(
    original,
    0,
    { ...original.primary, first: 'New name' },
    true,
    false,
  )
  assert.equal(primaryEdit.primary.first, 'New name')
  assert.deepEqual(primaryEdit.members, original.members)
})

test('person updates require consent and guardian confirmation for a minor', () => {
  const original = validate(base)
  assert.throws(() => updatePerson(original, 1, original.members[0], false, false), /consent/)
  assert.throws(() => updatePerson(original, 2, original.members[1], true, false), /guardian/)
  assert.doesNotThrow(() => updatePerson(original, 2, original.members[1], true, true))
  assert.throws(
    () => updatePerson(original, 99, original.primary, true, true),
    /no longer available/,
  )
})

test('Other relationship needs no description and unfinished interests do not block family details', () => {
  const registration = {
    ...base,
    members: [{ ...base.members[0], relationship: 'Other' }],
  }
  assert.equal(validate(registration).members[0].relationship, 'Other')
  const unfinished = {
    ...registration,
    primary: { ...primary, interests: [{ slug: 'other', text: '' }] },
    interests: [{ slug: 'other', text: '' }],
    members: [{ ...registration.members[0], interests: [{ slug: 'other', text: '' }] }],
  }
  assert.doesNotThrow(() => validateStep(unfinished, 'details'))
  assert.doesNotThrow(() => validateStep(unfinished, 'members'))
  assert.throws(() => validateStep(unfinished, 'interests'), /Enter other interest/)
  assert.throws(() => validate(unfinished), /Enter other interest/)
  assert.equal(unfinished.members[0].interests[0].slug, 'other')
})

test('keeps household and four personal selections separate', () => {
  const result = validate(base)
  assert.deepEqual(result.interests, pick('hospitality'))
  assert.deepEqual(
    [result.primary, ...result.members].map((p) => p.interests[0].slug),
    ['outreach', 'worship', 'kids-youth', 'teaching'],
  )
})
test('supports one-person household and optional interests', () => {
  assert.deepEqual(
    validate({
      ...base,
      primary: { ...primary, interests: [] },
      interests: [],
      members: [],
      guardian: false,
    }).members,
    [],
  )
})
test('supports individual registration', () => {
  assert.equal(
    validate({
      ...base,
      type: 'individual',
      primary: { ...primary, relationship: '', interests: [] },
      interests: [],
      members: [],
      guardian: false,
    }).type,
    'individual',
  )
})
test('keeps optional personal interests on an individual registration', () => {
  const interests = [...pick('worship'), { slug: 'other', text: 'Community garden' }]
  const individual = {
    ...base,
    type: 'individual',
    primary: { ...primary, relationship: '', interests },
    interests: [],
    members: [],
    guardian: false,
  }
  assert.deepEqual(validate(individual).primary.interests, interests)
  assert.throws(() => validate({ ...individual, interests: pick('hospitality') }))
  assert.throws(() =>
    validate({ ...individual, primary: { ...individual.primary, interests: pick('unknown') } }),
  )
})
test('rejects invalid contact, consent, relationships, interests and minor contact', () => {
  for (const invalid of [
    { ...base, consent: false },
    { ...base, guardian: false },
    { ...base, primary: { ...primary, email: 'invalid' } },
    { ...base, primary: { ...primary, phone: 'abc' } },
    { ...base, members: [{ ...base.members[1], email: 'child@example.invalid' }] },
    { ...base, members: [{ ...base.members[0], relationship: 'wrong' }] },
    { ...base, interests: pick('unknown') },
    { ...base, interests: [...pick('worship'), ...pick('worship')] },
    { ...base, interests: [{ slug: 'worship', text: 'no' }] },
    { ...base, label: 'a'.repeat(101) },
    { ...base, members: Array(20).fill(base.members[0]) },
  ]) {
    assert.throws(() => validate(invalid))
  }
})

test('validates optional emergency contacts for individuals and household members', () => {
  const contact = { name: ' Sam Example ', phone: '(515) 555-0100' }
  const clean = { name: 'Sam Example', phone: '(515) 555-0100', email: '' }
  const individual = {
    ...base,
    type: 'individual',
    primary: { ...primary, relationship: '', interests: [], emergencyContact: contact },
    members: [],
    interests: [],
    guardian: false,
  }
  assert.deepEqual(validate(individual).primary.emergencyContact, clean)
  const family = validate({
    ...base,
    primary: { ...primary, emergencyContact: contact },
    members: base.members.map((p) => ({ ...p, emergencyContact: contact })),
  })
  assert.deepEqual(
    [family.primary, ...family.members].map((p) => p.emergencyContact),
    Array(4).fill(clean),
  )
  assert.equal(validate(base).primary.emergencyContact, undefined)
  assert.equal(
    validate({
      ...individual,
      primary: { ...individual.primary, emergencyContact: { name: '', phone: '', email: '' } },
    }).primary.emergencyContact,
    undefined,
  )
  for (const emergencyContact of [
    { ...contact, name: ' ' },
    { ...contact, phone: 'no' },
    { ...contact, email: 'invalid' },
  ]) {
    assert.throws(() =>
      validate({ ...individual, primary: { ...individual.primary, emergencyContact } }),
    )
  }
})
