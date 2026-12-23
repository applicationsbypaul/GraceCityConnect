import { test, expect } from './fixtures'
import { createHousehold, createLinkedHousehold, householdName, signIn } from './helpers'

test('wrong sign-in codes are rejected and a second account cannot link the receipt', async ({
  page,
}) => {
  await createHousehold(page)
  await page.goto('/#member')
  await page.getByLabel('Email address', { exact: true }).fill('other@example.invalid')
  await page.getByRole('button', { name: 'Email me a code', exact: true }).click()
  await page.getByLabel('Sign-in code', { exact: true }).fill('000000')
  await page.getByRole('button', { name: 'Verify and sign in', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('123456')
  await page.getByLabel('Sign-in code', { exact: true }).fill('123456')
  await page.getByRole('button', { name: 'Verify and sign in', exact: true }).click()
  await page.getByRole('button', { name: 'Link my registration', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('primary contact')
  await expect(page.getByRole('region', { name: householdName, exact: true })).toHaveCount(0)
})

test('temporary sign-in survives refresh but does not sign in a separate tab', async ({
  page,
  context,
}) => {
  await createLinkedHousehold(page)
  await page.reload()
  await expect(page.getByRole('region', { name: householdName, exact: true })).toBeVisible()
  const otherTab = await context.newPage()
  await otherTab.goto('/#member')
  await expect(otherTab.getByRole('heading', { name: 'Member sign-in', exact: true })).toBeVisible()
  await expect(otherTab.getByRole('region', { name: householdName, exact: true })).toHaveCount(0)
})

test('remembered sign-in restores in another tab and signing out clears it', async ({
  page,
  context,
}) => {
  await createLinkedHousehold(page, true)
  await page.close()
  const returningPage = await context.newPage()
  await returningPage.goto('/#member')
  await expect(
    returningPage.getByRole('region', { name: householdName, exact: true }),
  ).toBeVisible()
  await returningPage.getByRole('button', { name: 'Sign out', exact: true }).click()
  await returningPage.reload()
  await expect(
    returningPage.getByRole('heading', { name: 'Member sign-in', exact: true }),
  ).toBeVisible()
  const newTab = await context.newPage()
  await newTab.goto('/#member')
  await expect(newTab.getByRole('heading', { name: 'Member sign-in', exact: true })).toBeVisible()
})

test('signing in with a second demo account shows no registrations owned by the first', async ({
  page,
}) => {
  await createLinkedHousehold(page)
  await page.getByRole('button', { name: 'Sign out', exact: true }).click()
  await signIn(page, 'other@example.invalid')
  await expect(page.getByText('No linked registrations yet.', { exact: false })).toBeVisible()
  await expect(page.getByRole('region', { name: householdName, exact: true })).toHaveCount(0)
})
