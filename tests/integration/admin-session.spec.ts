import { test, expect } from './fixtures'
import { authenticatorCode } from './authenticator'

test('admin MFA session survives refresh in the same tab but not a new tab, then clears on sign-out', async ({
  page,
  context,
  accounts,
}) => {
  const administrator = await accounts.createAdministrator()
  await page.goto('/#admin')
  await page.getByLabel('Email', { exact: true }).fill(administrator.email)
  await page.getByLabel('Password', { exact: true }).fill(administrator.password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(
    page.getByRole('heading', { name: 'Set up two-step verification', exact: true }),
  ).toBeVisible()
  const secret = await page.locator('code').innerText()
  await page.getByLabel('Authenticator code').fill(authenticatorCode(secret))
  await page.getByRole('button', { name: 'Verify', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Admin Dashboard', exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Admin Dashboard', exact: true })).toBeVisible()

  const separateTab = await context.newPage()
  await separateTab.goto('/#admin')
  await expect(
    separateTab.getByRole('heading', { name: 'Administrator sign-in', exact: true }),
  ).toBeVisible()
  await separateTab.close()

  await page.getByRole('button', { name: 'Sign out', exact: true }).click()
  await page.reload()
  await expect(
    page.getByRole('heading', { name: 'Administrator sign-in', exact: true }),
  ).toBeVisible()
  expect(await page.evaluate(() => sessionStorage.getItem('grace-admin'))).toBeNull()
})

test('revoked administrator access prevents dashboard restoration after refresh', async ({
  page,
  accounts,
}) => {
  const administrator = await accounts.createAdministrator()
  await page.goto('/#admin')
  await page.getByLabel('Email', { exact: true }).fill(administrator.email)
  await page.getByLabel('Password', { exact: true }).fill(administrator.password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  const secret = await page.locator('code').innerText()
  await page.getByLabel('Authenticator code').fill(authenticatorCode(secret))
  await page.getByRole('button', { name: 'Verify', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Admin Dashboard', exact: true })).toBeVisible()
  await accounts.database.query('delete from grace_private.admin_users where user_id=$1', [
    administrator.id,
  ])
  await page.reload()
  await expect(
    page.getByRole('heading', { name: 'Administrator sign-in', exact: true }),
  ).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Registrations', exact: true })).toHaveCount(0)
})
