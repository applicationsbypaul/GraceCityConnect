import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { test, expect } from './fixtures'
import { signInThroughCapturedEmail } from './sign-in'
import { enterPersonDetails, nextStep } from '../e2e/helpers'

function individualRegistration(email: string) {
  return {
    type: 'individual',
    label: '',
    consent: true,
    guardian: false,
    address: { line1: '123 Test Street', line2: '', city: '', state: '', zip: '' },
    interests: [],
    members: [],
    primary: {
      first: 'Casey',
      last: 'Example',
      email,
      phone: '',
      preference: 'email',
      age: 'adult',
      relationship: '',
      interests: [{ slug: 'worship', text: '' }],
      emergencyContact: { name: 'Sam Example', phone: '5635550100', email: '' },
    },
  }
}

async function sendRegistration(publicKey: string, payload: object, accessToken?: string) {
  return fetch('http://127.0.0.1:54325/functions/v1/submit-registration', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'http://127.0.0.1:5186',
      apikey: publicKey,
      ...(accessToken ? { authorization: 'Bearer ' + accessToken } : {}),
    },
    body: JSON.stringify({ token: 'local-captcha-token', ...payload }),
  })
}

test('concurrent signed-in submissions create exactly one owned registration and retries do not duplicate it', async ({
  page,
  accounts,
}) => {
  const email = accounts.newEmail()
  const { client, session } = await signInThroughCapturedEmail(page, email, accounts.configuration)
  const payloads = ['First', 'Second'].map((first) => ({
    requestId: randomUUID(),
    registration: {
      ...individualRegistration(email),
      primary: { ...individualRegistration(email).primary, first },
    },
  }))
  const responses = await Promise.all(
    payloads.map((payload) =>
      sendRegistration(accounts.configuration.publicKey, payload, session.access_token),
    ),
  )
  expect(responses.map((response) => response.status).sort()).toEqual([202, 409])
  const winner = responses.findIndex((response) => response.status === 202)
  expect(await responses[winner].json()).toEqual({ accepted: true, linked: true })
  const retry = await sendRegistration(
    accounts.configuration.publicKey,
    payloads[winner],
    session.access_token,
  )
  expect(retry.status).toBe(202)
  const records = (await client.rpc('member_registrations')).data
  expect(records).toHaveLength(1)
  expect(records[0].id).toBe(payloads[winner].requestId)
  expect(
    (
      await client.rpc('create_member_registration', {
        p_id: randomUUID(),
        p_user: session.user.id,
        p_data: individualRegistration(email),
        p_dedupe: 'f'.repeat(64),
      })
    ).error,
  ).not.toBeNull()
  expect(
    (await accounts.database.query('select count(*)::int as count from public.submissions')).rows[0]
      .count,
  ).toBe(1)
  await page.goto('/#household')
  await expect(
    page.getByRole('heading', { name: 'You already have a registration', exact: true }),
  ).toBeVisible()
})

test('individual expansion preserves submission ID, ownership, contacts, interests, and address', async ({
  page,
  accounts,
}) => {
  const email = accounts.newEmail()
  const { client, session } = await signInThroughCapturedEmail(page, email, accounts.configuration)
  const id = randomUUID()
  const created = await sendRegistration(
    accounts.configuration.publicKey,
    { requestId: id, registration: individualRegistration(email) },
    session.access_token,
  )
  expect(created.status).toBe(202)
  await page.reload()
  await page.getByRole('button', { name: 'Add household members', exact: true }).click()
  await page.getByLabel('Household name (optional)').fill('Expanded Household')
  await nextStep(page)
  await page.getByRole('button', { name: 'Add another member' }).click()
  const child = page.locator('fieldset.member-card').last()
  await enterPersonDetails(child, 'Riley', 'Example')
  await child.getByLabel('Relationship').selectOption('Child')
  await child.getByLabel('Age group').selectOption('minor')
  await nextStep(page)
  await nextStep(page)
  await page.getByLabel('Use the same emergency contact for everyone').check()
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Sam Example')
  await nextStep(page)
  await page.getByLabel(/^I consent to Grace City Church/).check()
  await page.getByLabel(/^I am the parent or guardian/).check()
  await page.getByRole('button', { name: 'Save changes', exact: true }).click()
  await page.getByRole('button', { name: 'Back to my household', exact: true }).click()
  await page.reload()
  const records = (await client.rpc('member_registrations')).data
  expect(records).toHaveLength(1)
  expect(records[0].id).toBe(id)
  expect(records[0].registration.type).toBe('household')
  expect(records[0].registration.primary.email).toBe(email)
  expect(records[0].registration.primary.interests).toEqual([{ slug: 'worship', text: '' }])
  expect(records[0].registration.primary.emergencyContact.name).toBe('Sam Example')
  expect(records[0].registration.address.line1).toBe('123 Test Street')
  expect(records[0].registration.members).toHaveLength(1)
  const downgrade = await sendRegistration(
    accounts.configuration.publicKey,
    { requestId: randomUUID(), updateId: id, registration: individualRegistration(email) },
    session.access_token,
  )
  expect(downgrade.status).toBe(403)
})

test('an account cannot claim a second anonymous submission and matching email alone never links old records', async ({
  page,
  accounts,
}) => {
  const email = accounts.newEmail()
  const ids = [randomUUID(), randomUUID()]
  const receipts: string[] = []
  for (const [index, id] of ids.entries()) {
    const registration = individualRegistration(email)
    registration.primary.first = 'Anonymous ' + index
    const response = await sendRegistration(accounts.configuration.publicKey, {
      requestId: id,
      registration,
    })
    expect(response.status).toBe(202)
    receipts.push((await response.json()).claimToken)
  }
  const { client, session } = await signInThroughCapturedEmail(page, email, accounts.configuration)
  expect((await client.rpc('member_registrations')).data).toEqual([])
  // Reusing the anonymous request ID must never attach that preexisting submission.
  const registration = individualRegistration(email)
  registration.primary.first = 'Anonymous 0'
  const blocked = await sendRegistration(
    accounts.configuration.publicKey,
    { requestId: ids[0], registration },
    session.access_token,
  )
  expect(blocked.status).toBe(409)
  registration.primary.first = 'Attempted overwrite'
  const collision = await sendRegistration(
    accounts.configuration.publicKey,
    { requestId: ids[0], registration },
    session.access_token,
  )
  expect(collision.status).toBe(409)
  expect(
    (
      await accounts.database.query(
        'select first_name from public.members where submission_id=$1 and position=0',
        [ids[0]],
      )
    ).rows[0].first_name,
  ).toBe('Anonymous 0')
  expect((await client.rpc('member_registrations')).data).toEqual([])
  expect(
    (await client.rpc('claim_registration', { p_id: ids[0], p_token: receipts[0] })).error,
  ).toBeNull()
  expect(
    (await client.rpc('claim_registration', { p_id: ids[1], p_token: receipts[1] })).error?.code,
  ).toBe('23505')
  expect((await client.rpc('member_registrations')).data).toHaveLength(1)
  await expect(
    accounts.database.query(
      'insert into grace_private.registration_owners(submission_id,user_id) values($1,$2)',
      [ids[1], session.user.id],
    ),
  ).rejects.toMatchObject({ code: '23505' })
  expect(
    (await accounts.database.query('select count(*)::int as count from public.submissions')).rows[0]
      .count,
  ).toBe(2)
})

test('migration preflight stops for legacy duplicate owners without deleting their registrations', async ({
  page,
  accounts,
}) => {
  const email = accounts.newEmail()
  const { session } = await signInThroughCapturedEmail(page, email, accounts.configuration)
  const ids = [randomUUID(), randomUUID()]
  for (const [index, id] of ids.entries()) {
    const registration = individualRegistration(email)
    registration.primary.first = 'Legacy ' + index
    expect(
      (await sendRegistration(accounts.configuration.publicKey, { requestId: id, registration }))
        .status,
    ).toBe(202)
  }
  const migration = (
    await readFile(
      new URL('../../supabase/migrations/202612220001_single_registration.sql', import.meta.url),
      'utf8',
    )
  )
    .replace(/^begin;\s*/, '')
    .replace(/commit;\s*$/, '')
  await accounts.database.query('begin')
  try {
    await accounts.database.query('drop index grace_private.registration_owners_one_per_user')
    await accounts.database.query(
      'insert into grace_private.registration_owners(submission_id,user_id) select unnest($1::uuid[]),$2::uuid',
      [ids, session.user.id],
    )
    await accounts.database.query('savepoint before_migration')
    await expect(accounts.database.query(migration)).rejects.toThrow(
      'Some accounts own multiple registrations',
    )
    await accounts.database.query('rollback to savepoint before_migration')
    expect(
      (await accounts.database.query('select count(*)::int as count from public.submissions'))
        .rows[0].count,
    ).toBe(2)
    expect(
      (
        await accounts.database.query(
          'select count(*)::int as count from grace_private.registration_owners where user_id=$1',
          [session.user.id],
        )
      ).rows[0].count,
    ).toBe(2)
  } finally {
    await accounts.database.query('rollback')
  }
})
