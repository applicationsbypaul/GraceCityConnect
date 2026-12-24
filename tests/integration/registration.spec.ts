import { test, expect } from './fixtures'
import { createHousehold, householdName } from '../e2e/helpers'
import { signInThroughCapturedEmail } from './sign-in'

test('real registration links to a verified local account and retains a person edit after refresh', async ({
  page,
  accounts,
}) => {
  const email = accounts.newEmail()
  await createHousehold(page, email)
  await signInThroughCapturedEmail(page, email, accounts.configuration)
  await page.getByRole('button', { name: 'Link my registration', exact: true }).click()
  const household = page.getByRole('region', { name: householdName, exact: true })
  await expect(household).toBeVisible()
  await household.getByRole('button', { name: /^Next members/ }).click()
  await household.getByRole('button', { name: 'Update Morgan Example', exact: true }).click()
  await page.getByLabel('First name').fill('Morgan Changed')
  await page.getByLabel(/^I consent to Grace City Church/).check()
  await page.getByRole('button', { name: 'Save changes', exact: true }).click()
  await household.getByRole('button', { name: /^Next members/ }).click()
  await expect(household.getByRole('heading', { name: 'Morgan Changed Example' })).toBeVisible()
  await page.reload()
  await expect(household.locator('h3')).toHaveText([
    'Casey Example',
    'Morgan Changed Example',
    'Riley Example',
  ])
  const { rows } = await accounts.database.query(
    'select first_name from public.members where submission_id in (select submission_id from public.members where position=0 and email=$1) order by position',
    [email],
  )
  expect(rows.map((row: { first_name: string }) => row.first_name)).toEqual([
    'Casey',
    'Morgan Changed',
    'Riley',
  ])
})

test('a different real account cannot claim or update a known registration or read administrator data', async ({
  page,
  accounts,
}) => {
  const ownerEmail = accounts.newEmail()
  await createHousehold(page, ownerEmail)
  const outsiderEmail = accounts.newEmail()
  const { client, session } = await signInThroughCapturedEmail(
    page,
    outsiderEmail,
    accounts.configuration,
  )
  await page.getByRole('button', { name: 'Link my registration', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Could not link')
  expect((await client.rpc('member_registrations')).data).toEqual([])
  expect((await client.rpc('admin_registrations')).error).not.toBeNull()
  expect((await client.from('members').select('*')).error).not.toBeNull()
  const { rows } = await accounts.database.query(
    'select submission_id from public.members where position=0 and email=$1',
    [ownerEmail],
  )
  const registration = {
    type: 'household',
    label: 'Unauthorized change',
    consent: true,
    guardian: false,
    address: { line1: '', line2: '', city: '', state: '', zip: '' },
    interests: [],
    members: [],
    primary: {
      first: 'Outsider',
      last: 'Example',
      email: outsiderEmail,
      phone: '',
      preference: 'email',
      age: 'adult',
      relationship: 'Primary',
      interests: [],
    },
  }
  const response = await fetch('http://127.0.0.1:54325/functions/v1/submit-registration', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'http://127.0.0.1:5186',
      apikey: accounts.configuration.publicKey,
      authorization: 'Bearer ' + session.access_token,
    },
    body: JSON.stringify({
      registration,
      updateId: rows[0].submission_id,
      requestId: crypto.randomUUID(),
      token: 'local-captcha-token',
    }),
  })
  expect(response.status).toBe(403)
  await page.goto('/#admin')
  await expect(
    page.getByRole('heading', { name: 'Administrator sign-in', exact: true }),
  ).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Registrations', exact: true })).toHaveCount(0)
})

test('the real handler rejects an unaccepted CAPTCHA before creating a registration', async ({
  accounts,
}) => {
  const response = await fetch('http://127.0.0.1:54325/functions/v1/submit-registration', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'http://127.0.0.1:5186',
      apikey: accounts.configuration.publicKey,
    },
    body: JSON.stringify({
      requestId: crypto.randomUUID(),
      token: 'rejected-local-token',
      registration: {
        type: 'individual',
        label: '',
        consent: true,
        guardian: false,
        address: { line1: '', line2: '', city: '', state: '', zip: '' },
        interests: [],
        members: [],
        primary: {
          first: 'Casey',
          last: 'Example',
          email: accounts.newEmail(),
          phone: '',
          preference: 'email',
          age: 'adult',
          relationship: '',
          interests: [],
        },
      },
    }),
  })
  expect(response.status).toBe(400)
  expect(
    (await accounts.database.query('select count(*)::integer as count from public.submissions'))
      .rows[0].count,
  ).toBe(0)
})
