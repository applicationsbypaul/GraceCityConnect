import { test, expect } from './fixtures'
import { createLinkedHousehold, householdName, nextStep } from './helpers'

test('a linked household retains independent emails and single-person edits after refresh', async ({
  page,
}) => {
  await createLinkedHousehold(page)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => document.documentElement.clientWidth),
  )
  const household = page.getByRole('region', { name: householdName, exact: true })
  await expect(household.locator('h3')).toHaveText([
    'Casey Example',
    'Morgan Example',
    'Riley Example',
  ])
  await household.getByRole('button', { name: /^Next members/ }).click()
  await household.getByRole('button', { name: 'Update Morgan Example', exact: true }).click()
  const adultEmail = page.getByLabel('Email', { exact: true })
  await expect(adultEmail).toBeEditable()
  await adultEmail.fill('updated@example.invalid')
  await page.getByLabel('First name').fill('Morgan Updated')
  await page.getByLabel(/^I consent to Grace City Church/).check()
  await page.getByRole('button', { name: 'Save changes', exact: true }).click()
  await household.getByRole('button', { name: /^Next members/ }).click()
  await expect(household.getByRole('heading', { name: 'Morgan Updated Example' })).toBeVisible()
  await page.reload()
  await household.getByRole('button', { name: /^Next members/ }).click()
  await expect(household.getByText('updated@example.invalid', { exact: true })).toBeVisible()
  await expect(household.locator('h3')).toHaveText([
    'Casey Example',
    'Morgan Updated Example',
    'Riley Example',
  ])
  await household.getByRole('button', { name: /^Previous members/ }).click()
  await household.getByRole('button', { name: 'Update Casey Example', exact: true }).click()
  await expect(page.getByLabel('Email', { exact: true })).toHaveValue('casey@example.invalid')
  await expect(page.getByLabel('Email', { exact: true })).not.toBeEditable()
})

test('Update all adds a minor without changing existing adults and requires guardian consent', async ({
  page,
}) => {
  await createLinkedHousehold(page)
  const household = page.getByRole('region', { name: householdName, exact: true })
  await household.getByRole('button', { name: 'Update all', exact: true }).click()
  await nextStep(page)
  await page.getByRole('button', { name: 'Add another member' }).click()
  const child = page.locator('fieldset.member-card').last()
  await child.getByLabel('First name').fill('Taylor')
  await child.getByLabel('Last name').fill('Example')
  await child.getByLabel('Relationship').selectOption('Child')
  await child.getByLabel('Age group').selectOption('minor')
  await expect(child.getByLabel('Mobile phone')).toHaveCount(0)
  await nextStep(page)
  await nextStep(page)
  await page.getByLabel('Use the same emergency contact for everyone').check()
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Sam Example')
  await nextStep(page)
  await page.getByLabel(/^I consent to Grace City Church/).check()
  await page.getByRole('button', { name: 'Save changes', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Review', exact: true })).toBeVisible()
  await page.getByLabel(/^I am the parent or guardian/).check()
  await page.getByRole('button', { name: 'Save changes', exact: true }).click()
  await page.getByRole('button', { name: 'Back to my household', exact: true }).click()
  await page.reload()
  await expect(household.locator('h3')).toHaveText([
    'Casey Example',
    'Morgan Example',
    'Riley Example',
    'Taylor Example',
  ])
  await household.getByRole('button', { name: /^Previous members/ }).click()
  await household.getByRole('button', { name: 'Update Taylor Example', exact: true }).click()
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Sam Example')
})
