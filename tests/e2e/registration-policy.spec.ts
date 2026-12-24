import { test, expect } from './fixtures'
import { createHousehold, enterPersonDetails, nextStep, signIn } from './helpers'

test('a signed-in member creates one registration and expands it into a household', async ({
  page,
}) => {
  await signIn(page)
  await page.getByRole('link', { name: 'Create a single account', exact: true }).click()
  await expect(page.getByLabel('Email', { exact: true })).not.toBeEditable()
  await enterPersonDetails(page, 'Casey', 'Example')
  await nextStep(page)
  await nextStep(page)
  await nextStep(page)
  await page.getByLabel(/^I consent to Grace City Church/).check()
  await page.getByRole('button', { name: 'Submit registration', exact: true }).click()
  await page.getByRole('link', { name: 'View my household', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Link my registration', exact: true })).toHaveCount(
    0,
  )
  await expect(page.locator('.household-deck')).toHaveAttribute('data-depth', '1')
  await expect(page.getByRole('button', { name: /^Next members/ })).toHaveCount(0)
  await page.goto('/#household')
  await expect(
    page.getByRole('heading', { name: 'You already have a registration', exact: true }),
  ).toBeVisible()
  await page.getByRole('link', { name: 'Open My household', exact: true }).click()
  await page.getByRole('button', { name: 'Add household members', exact: true }).click()
  await page.getByLabel('Household name (optional)').fill('Expanded Household')
  await nextStep(page)
  await page.getByRole('button', { name: 'Add another member' }).click()
  const member = page.locator('fieldset.member-card').last()
  await enterPersonDetails(member, 'Morgan', 'Example')
  await member.getByLabel('Relationship').selectOption('Other')
  await nextStep(page)
  await nextStep(page)
  await nextStep(page)
  await page.getByLabel(/^I consent to Grace City Church/).check()
  await page.getByRole('button', { name: 'Save changes', exact: true }).click()
  await page.getByRole('button', { name: 'Back to my household', exact: true }).click()
  await page.reload()
  await expect(page.getByRole('region')).toHaveCount(1)
  await expect(
    page.getByRole('region', { name: 'Expanded Household', exact: true }).locator('h3'),
  ).toHaveText(['Casey Example', 'Morgan Example'])
  await expect(
    page.getByRole('button', { name: 'Add household members', exact: true }),
  ).toHaveCount(0)
  const pair = page.getByRole('region', { name: 'Expanded Household', exact: true })
  await expect(pair.locator('.household-deck')).toHaveAttribute('data-depth', '2')
  await expect(pair.getByRole('heading', { level: 3 })).toHaveCount(2)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const firstCard = await pair.locator('.person-preview').first().boundingBox()
  const secondCard = await pair.locator('.person-preview').last().boundingBox()
  expect(firstCard!.x + firstCard!.width).toBeLessThanOrEqual(secondCard!.x)
  await pair.getByRole('button', { name: 'Select Morgan Example', exact: true }).click()
  await expect(pair.locator('[data-position="active"] h3')).toHaveText('Morgan Example')
  await expect(
    pair.getByRole('button', { name: 'Update Morgan Example', exact: true }),
  ).toBeVisible()
  await expect(pair.getByRole('heading', { level: 3 })).toHaveCount(2)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('anonymous registrations with repeated primary emails stay separate and are flagged for administrators', async ({
  page,
}) => {
  await createHousehold(page)
  await page.goto('/#individual')
  await enterPersonDetails(page, 'Casey', 'Duplicate')
  await page.getByLabel('Email', { exact: true }).fill('casey@example.invalid')
  await nextStep(page)
  await nextStep(page)
  await nextStep(page)
  await page.getByLabel(/^I consent to Grace City Church/).check()
  await page.getByRole('button', { name: 'Submit registration', exact: true }).click()
  await expect(
    page.getByRole('heading', { name: 'Registration received', exact: true }),
  ).toBeVisible()
  await page.goto('/#admin')
  await page.getByRole('button', { name: 'Open demo dashboard', exact: true }).click()
  await expect(page.getByText('Possible duplicate email', { exact: true })).toHaveCount(2)
  await page.getByLabel('Search names or contact details').fill('Duplicate')
  await expect(page.getByText('Possible duplicate email', { exact: true })).toHaveCount(1)
  await expect(page.getByRole('row').filter({ hasText: 'Casey Duplicate' })).toBeVisible()
})
