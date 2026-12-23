import { test, expect } from './fixtures'
import { enterPersonDetails, nextStep } from './helpers'

test('individual registration validates Other interests, formats phones, and reaches the demo dashboard', async ({
  page,
}) => {
  await page.goto('/#individual')
  await enterPersonDetails(page, 'Jordan', 'Tester')
  await page.getByLabel('Email', { exact: true }).fill('jordan@example.invalid')
  const phone = page.getByLabel('Mobile phone')
  await phone.fill('abc5635550100xyz')
  await phone.blur()
  await expect(phone).toHaveValue('(563) 555-0100')
  await nextStep(page)
  await page.getByLabel('Other', { exact: true }).check()
  await nextStep(page)
  await expect(page.getByRole('heading', { name: 'Ministry Interests', exact: true })).toBeVisible()
  await page.getByLabel('Other interest').fill('Gardening')
  await nextStep(page)
  await nextStep(page)
  await page.getByRole('button', { name: 'Submit registration', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Review', exact: true })).toBeVisible()
  await page.getByLabel(/^I consent to Grace City Church/).check()
  await page.getByRole('button', { name: 'Submit registration', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Registration received' })).toBeVisible()

  await page.getByRole('link', { name: 'Admin sign-in', exact: true }).click()
  await page.getByRole('button', { name: 'Open demo dashboard', exact: true }).click()
  const registration = page.getByRole('row').filter({ hasText: 'Jordan Tester' })
  await registration.getByRole('button', { name: 'View Jordan Tester', exact: true }).click()
  await expect(page.getByText('Other · Gardening', { exact: true })).toBeVisible()
})
