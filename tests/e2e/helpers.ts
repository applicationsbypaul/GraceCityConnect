import { expect, type Locator, type Page } from '@playwright/test'

export const householdName = 'Example Test Household'
export const primaryEmail = 'casey@example.invalid'

export async function nextStep(page: Page) {
  await page.getByRole('button', { name: /^(Next|Review registration)/ }).click()
}

export async function enterPersonDetails(container: Page | Locator, first: string, last: string) {
  await container.getByLabel('First name').fill(first)
  await container.getByLabel('Last name').fill(last)
}

export async function enterEmergencyContact(
  container: Locator,
  name: string,
  phone = '5635550100',
) {
  await container.getByLabel('Name', { exact: true }).fill(name)
  await container.getByLabel('Phone', { exact: true }).fill(phone)
  await container.getByLabel('Phone', { exact: true }).blur()
}

export async function signIn(page: Page, email = primaryEmail, rememberDevice = false) {
  await page.goto('/#member')
  await page.getByLabel('Email address', { exact: true }).fill(email)
  await page.getByLabel('Remember this device').setChecked(rememberDevice)
  await page.getByRole('button', { name: 'Email me a code', exact: true }).click()
  await page.getByLabel('Sign-in code', { exact: true }).fill('123456')
  await page.getByRole('button', { name: 'Verify and sign in', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'My household', exact: true })).toBeVisible()
}

export async function createHousehold(page: Page, email = primaryEmail) {
  await page.goto('/#household')
  await enterPersonDetails(page, 'Casey', 'Example')
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Household name (optional)').fill(householdName)
  await nextStep(page)

  await page.getByRole('button', { name: 'Add another member' }).click()
  const adult = page.locator('fieldset.member-card').last()
  await enterPersonDetails(adult, 'Morgan', 'Example')
  const namedAdult = page.getByRole('group', { name: 'Morgan Example', exact: true })
  await namedAdult.getByLabel('Relationship').selectOption('Other')
  await namedAdult.getByLabel('Email', { exact: true }).fill('morgan@example.invalid')

  await page.getByRole('button', { name: 'Add another member' }).click()
  const child = page.locator('fieldset.member-card').last()
  await enterPersonDetails(child, 'Riley', 'Example')
  const namedChild = page.getByRole('group', { name: 'Riley Example', exact: true })
  await namedChild.getByLabel('Relationship').selectOption('Child')
  await namedChild.getByLabel('Age group').selectOption('minor')
  await expect(namedChild.getByLabel('Email', { exact: true })).toHaveCount(0)
  await expect(namedChild.getByLabel('Mobile phone')).toHaveCount(0)
  await nextStep(page)

  const interests = page.getByRole('group', { name: 'Household interests', exact: true })
  await interests.getByLabel('Other', { exact: true }).check()
  await interests.getByLabel('Other interest').fill('Gardening')
  await nextStep(page)
  await enterEmergencyContact(
    page.getByRole('group', { name: 'Everyone in your household' }),
    'Sam Example',
  )
  await nextStep(page)
  await page.getByLabel(/^I consent to Grace City Church/).check()
  await page.getByLabel(/^I am the parent or guardian/).check()
  await page.getByRole('button', { name: 'Submit registration', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Registration received' })).toBeVisible()
}

export async function createLinkedHousehold(page: Page, rememberDevice = false) {
  await createHousehold(page)
  await signIn(page, primaryEmail, rememberDevice)
  await page.getByRole('button', { name: 'Link my registration', exact: true }).click()
  await expect(page.getByRole('region', { name: householdName, exact: true })).toBeVisible()
}

export async function openHouseholdEmergencyContacts(page: Page) {
  await page
    .getByRole('region', { name: householdName, exact: true })
    .getByRole('button', { name: 'Update all', exact: true })
    .click()
  await nextStep(page)
  await nextStep(page)
  await nextStep(page)
  await expect(page.getByRole('heading', { name: 'Emergency Contact', exact: true })).toBeVisible()
}
