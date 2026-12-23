import { expect, type Page } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { findLocalSignInEmail } from '../../scripts/integration/test-accounts.mjs'

type PublicConfiguration = { apiUrl: string; publicKey: string }

export async function signInThroughCapturedEmail(
  page: Page,
  email: string,
  configuration: PublicConfiguration,
) {
  const previousMessage = await findLocalSignInEmail(email)
  await page.goto('/#member')
  await page.getByLabel('Email address', { exact: true }).fill(email)
  await page.getByRole('button', { name: 'Email me a code', exact: true }).click()
  await expect(page.getByLabel('Sign-in code', { exact: true })).toBeVisible()
  let message
  await expect
    .poll(
      async () => {
        message = await findLocalSignInEmail(email)
        return Boolean(message && message.ID !== previousMessage?.ID)
      },
      { timeout: 15000 },
    )
    .toBe(true)
  const latestMessage = await findLocalSignInEmail(email)
  const body = (latestMessage.HTML || latestMessage.Text || '').replaceAll('&amp;', '&')
  const urls = body.match(/https?:\/\/[^\s"'<>]+/g) || []
  const confirmationUrl = urls
    .map((value: string) => new URL(value))
    .find(
      (url: URL) =>
        url.origin === configuration.apiUrl &&
        url.pathname === '/auth/v1/verify' &&
        url.searchParams.has('token'),
    )
  expect(
    confirmationUrl,
    'Local default Auth email must contain its verification link',
  ).toBeDefined()
  const client = createClient(configuration.apiUrl, configuration.publicKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data, error } = await client.auth.verifyOtp({
    token_hash: confirmationUrl!.searchParams.get('token')!,
    type: 'email',
  })
  expect(error).toBeNull()
  expect(data.session).not.toBeNull()
  // Local Auth's default email uses a link. Restore that real verified session for browser tests.
  await page.evaluate(
    (session) => sessionStorage.setItem('grace-member', JSON.stringify(session)),
    data.session,
  )
  await page.reload()
  await expect(page.getByRole('heading', { name: 'My household', exact: true })).toBeVisible()
  return { client, session: data.session! }
}
