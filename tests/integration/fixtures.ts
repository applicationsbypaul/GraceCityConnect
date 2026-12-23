import { test as base, expect } from '@playwright/test'
import { createLocalTestAccounts } from '../../scripts/integration/test-accounts.mjs'

type LocalTestAccounts = Awaited<ReturnType<typeof createLocalTestAccounts>>

export const test = base.extend<{ accounts: LocalTestAccounts; localNetwork: void }>({
  accounts: async ({}, use) => {
    const accounts = await createLocalTestAccounts()
    try {
      await use(accounts)
    } finally {
      await accounts.dispose()
    }
  },
  localNetwork: [
    async ({ context }, use) => {
      const blockedOrigins: string[] = []
      await context.route('**/*', async (route) => {
        const url = new URL(route.request().url())
        if (['http://127.0.0.1:5186', 'http://127.0.0.1:54325'].includes(url.origin)) {
          await route.continue()
        } else if (
          url.hostname === 'challenges.cloudflare.com' &&
          url.pathname === '/turnstile/v0/api.js'
        ) {
          await route.fulfill({
            contentType: 'application/javascript',
            body: "window.turnstile = { render: function(element, options) { options.callback('local-captcha-token'); return 'local-widget'; }, remove: function() {} };",
          })
        } else if (url.hostname === 'fonts.googleapis.com') {
          await route.fulfill({ contentType: 'text/css', body: '' })
        } else {
          blockedOrigins.push(url.origin)
          await route.abort('blockedbyclient')
        }
      })
      await use()
      expect(blockedOrigins, 'Integration browser must use only the local test services').toEqual(
        [],
      )
    },
    { auto: true },
  ],
})

export { expect }
