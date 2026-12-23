import { test as base, expect } from '@playwright/test'

export const test = base.extend<{ restrictNetwork: void }>({
  restrictNetwork: [
    async ({ context, baseURL }, use) => {
      const blockedRequests: string[] = []
      await context.route('**/*', async (route) => {
        const url = new URL(route.request().url())
        if (url.origin === new URL(baseURL!).origin) {
          await route.continue()
        } else if (url.hostname === 'fonts.googleapis.com') {
          await route.fulfill({ contentType: 'text/css', body: '' })
        } else {
          blockedRequests.push(url.origin)
          await route.abort('blockedbyclient')
        }
      })
      await use()
      expect(blockedRequests, 'Demo tests must not contact hosted services').toEqual([])
    },
    { auto: true },
  ],
})

export { expect }
